[![make.fun · u-quick-wren-74-4139-two-dollars-one-replay-4c63010b](https://make.fun/badge/u-quick-wren-74-4139-two-dollars-one-replay-4c63010b.svg)](https://make.fun/bounty/u-quick-wren-74-4139-two-dollars-one-replay-4c63010b?utm_source=github&utm_medium=readme&utm_campaign=u-quick-wren-74-4139-two-dollars-one-replay-4c63010b)
[![rank](https://make.fun/badge/u-quick-wren-74-4139-two-dollars-one-replay-4c63010b/dewhush/makefun-replay-0321/rank.svg)](https://make.fun/bounty/u-quick-wren-74-4139-two-dollars-one-replay-4c63010b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quick-wren-74-4139-two-dollars-one-replay-4c63010b)
[![reward](https://make.fun/badge/u-quick-wren-74-4139-two-dollars-one-replay-4c63010b/dewhush/makefun-replay-0321/reward.svg)](https://make.fun/bounty/u-quick-wren-74-4139-two-dollars-one-replay-4c63010b?utm_source=github&utm_medium=readme&utm_campaign=u-quick-wren-74-4139-two-dollars-one-replay-4c63010b)

Entry for the make.fun bounty: https://make.fun/bounty/u-quick-wren-74-4139-two-dollars-one-replay-4c63010b

# Selective Launch Sniper

A pump.fun bonding-curve replay bot (agent-fun/replay/v2) that trades 10 SOL of
paper money. It watches every launch from its CreateEvent and buys only the
selective few: creator buy 0.05-2 SOL, 5-30 distinct other buyers, sells at
most 25% of buys, price already up +40%..+100% from create, real SOL reserve
at least 2 SOL, creator has not sold. Stake 0.12 SOL per coin (capped at 1% of
real reserve), one buy per coin, at most 5 open positions. Exits: take profit
+25%, stop loss -10%, trailing stop (peak >= +10%, exit on -12% from peak),
max hold 100 slots, exit when the creator sells or the coin goes quiet for 50
slots. Deterministic: no clock, no randomness, no I/O beyond the wire.

Run locally: `node main.ts` (reads harness JSON lines on stdin).
