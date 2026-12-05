import { runBot, LAMPORTS_PER_SOL } from './vendor/makefun-bot.ts';
import type { OrderInput } from './vendor/makefun-bot.ts';

const SOL = LAMPORTS_PER_SOL;
const BPS = 10_000n;
const ENTRY_SLIPPAGE_BPS = 1500;
const EXIT_SLIPPAGE_BPS = 3000;
const MAX_BUY_LAMPORTS = 120_000_000n;
const MIN_BUY_LAMPORTS = 20_000_000n;
const MIN_DEV_BUY_LAMPORTS = 50_000_000n;
const MAX_DEV_BUY_LAMPORTS = 2_000_000_000n;

interface Track {
  createSlot: number;
  creator: string;
  createPrice: number;
  devBuyLamports: bigint;
  buyers: Set<string>;
  buyLamports: bigint;
  sellLamports: bigint;
  devSold: boolean;
  lastTradeSlot: number;
  bought: boolean;
}

const tracked = new Map<string, Track>();
const entrySlot = new Map<string, number>();
const peakValue = new Map<string, number>();

await runBot({
  onBatch(state, batch) {
    const orders: OrderInput[] = [];

    for (const f of batch.fills) {
      if (f.side === 'buy' && f.status === 'filled') entrySlot.set(f.mint, f.slot);
      else if (f.side === 'sell' && f.status === 'filled') {
        entrySlot.delete(f.mint);
        peakValue.delete(f.mint);
      }
    }

    for (const e of batch.events) {
      if (e.event === 'CreateEvent') {
        const createPrice = Number(e.virtual_quote_reserves) / Number(e.virtual_token_reserves);
        tracked.set(e.mint, {
          createSlot: e.slot,
          creator: e.creator,
          createPrice,
          devBuyLamports: 0n,
          buyers: new Set(),
          buyLamports: 0n,
          sellLamports: 0n,
          devSold: false,
          lastTradeSlot: e.slot,
          bought: false,
        });
      } else if (e.event === 'TradeEvent') {
        const t = tracked.get(e.mint);
        if (t === undefined) continue;
        const sol = BigInt(e.sol_amount);
        if (e.is_buy) {
          t.buyLamports += sol;
          if (e.user === t.creator) {
            if (e.slot === t.createSlot) t.devBuyLamports += sol;
          } else {
            t.buyers.add(e.user);
          }
        } else {
          t.sellLamports += sol;
          if (e.user === t.creator) t.devSold = true;
        }
        t.lastTradeSlot = e.slot;
      } else {
        tracked.delete(e.mint);
        entrySlot.delete(e.mint);
      }
    }

    const sellPending = new Set<string>();
    for (const p of state.pending.values()) {
      if (p.order.side === 'sell') sellPending.add(p.order.mint);
    }

    for (const [mint, pos] of state.positions) {
      if (sellPending.has(mint)) continue;
      const curve = state.curves.get(mint);
      if (curve === undefined || curve.complete) continue;
      const price = Number(curve.virtual_quote_reserves) / Number(curve.virtual_token_reserves);
      if (!Number.isFinite(price) || price <= 0) continue;
      const t = tracked.get(mint);
      let entry = entrySlot.get(mint);
      if (entry === undefined) {
        entry = state.slot;
        entrySlot.set(mint, entry);
      }
      const value = Number(pos.token_amount) * price;
      const cost = Number(pos.cost_lamports);
      const peak = Math.max(peakValue.get(mint) ?? 0, value);
      peakValue.set(mint, peak);
      const idle = t !== undefined && state.slot - t.lastTradeSlot >= 50;
      if (
        value >= cost * 1.25 ||
        value <= cost * 0.90 ||
        (peak >= cost * 1.10 && value <= peak * 0.88) ||
        state.slot - entry >= 100 ||
        (t !== undefined && t.devSold) ||
        idle
      ) {
        orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: EXIT_SLIPPAGE_BPS });
      }
    }

    const txFee = state.txFeeLamports();
    let cash = state.freeCashLamports();
    let committed = state.committedPositionCount();
    const pendingMints = new Set<string>();
    for (const p of state.pending.values()) pendingMints.add(p.order.mint);
    const maxOrders = state.hello.caps.max_orders_per_batch;
    const maxPositions = state.hello.caps.max_open_positions;

    for (const [mint, t] of tracked) {
      if (orders.length >= maxOrders) break;
      if (t.bought) continue;
      if (state.positions.has(mint) || pendingMints.has(mint)) continue;
      const curve = state.curves.get(mint);
      if (curve === undefined || curve.complete) continue;
      const age = batch.slot - t.createSlot;
      if (age < 2 || age > 40) continue;
      if (t.devBuyLamports < MIN_DEV_BUY_LAMPORTS || t.devBuyLamports > MAX_DEV_BUY_LAMPORTS) continue;
      if (t.buyers.size < 5 || t.buyers.size > 30) continue;
      if (t.sellLamports * BPS > t.buyLamports * 2500n) continue;
      if (t.devSold) continue;
      if (curve.real_quote_reserves < 2n * SOL) continue;
      if (!(t.createPrice > 0)) continue;
      const runup = Number(curve.virtual_quote_reserves) / Number(curve.virtual_token_reserves) / t.createPrice - 1;
      if (!(runup >= 0.4 && runup <= 1.0)) continue;
      const cap = state.maxBuyLamports(mint);
      const amount = cap < MAX_BUY_LAMPORTS ? cap : MAX_BUY_LAMPORTS;
      if (amount < MIN_BUY_LAMPORTS) continue;
      if (committed >= maxPositions) continue;
      if (cash < amount + txFee) continue;
      orders.push({ side: 'buy', mint, quote_lamports: amount, max_slippage_bps: ENTRY_SLIPPAGE_BPS });
      t.bought = true;
      cash -= amount + txFee;
      committed += 1;
    }

    return orders;
  },
});
