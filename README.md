# BTC Ledger — cross-sectional momentum bot with a dip sleeve

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Francis-G-Liu/btc-ledger/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Francis-G-Liu/btc-ledger/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

A trading bot for the make.fun competition *BTC Ledger: Trade 14 Assets, Keep
the Most BTC*. It starts with 1 BTC of paper money, trades ETH, SOL and RAY
quoted in BTC on 15-minute candles (288 steps), pays a 0.3% fee per trade, and
is scored on final BTC × (1 − worst drawdown).

## What it does

`main.ts` reads one JSON candle line per asset per step on stdin and answers
exactly one JSON decision line (`hold`, or `buy`/`sell` with a whole-number
percent of total holdings between 20 and 100). It is long-only and built
around selectivity first, capture second. Three sleeves share one risk shell:

- **Ignition sleeve**: when the cross-asset average 1-hour and 3-hour momentum
  clear thrust bars with breadth (a common-factor move, not a single-asset
  spike), assets enter staged toward cross-sectional target weights. Targets
  come from a volatility-normalized momentum score (3-hour and 1-hour returns
  over 24-candle volatility), soft-thresholded, powered, leader-boosted and
  capped per asset. Weak thrust and single-asset thrust open only 20% probes.
  Adds follow the targets under confirmation gates, with a cash reserve so one
  asset's adds cannot starve another's entry, and stranded sub-20% cash is
  deployed into the current buy instead of sitting idle.
- **Dip sleeve**: in a range regime, an asset that falls about 1% below its
  48-candle mean arms a dip entry; entry waits for the fall to pause, sizes by
  armed depth under a joint dip budget, and is blocked in freefall, in high
  volatility, while momentum is still deeply negative, and while the portfolio
  is in drawdown unless the dip is deep. Dips take profit at +2.2% or on a
  mean touch above +1.2%, stop out at a volatility-scaled stop, time out when
  the bounce is spent, and convert into trend positions when the bounce
  thrusts with breadth — a dip that turns into a trend birth is held, not sold.
- **Trend sleeve**: a steady grind (96-candle return above +1.2% with a high
  32-candle efficiency ratio) enters without a thrust bar, and persistent
  high-score trends enter on a persistence count.
- **Risk shell**: a volatility-scaled trailing stop with graduated derisking,
  shock exits on 15/30-minute drops, a breakeven lock, fast-fail and stall
  exits, a rollover profit-take, trend-decay and time stops, rotation out of a
  fading holding, a soft drawdown breaker (entries and adds block beyond 2.2%
  drawdown; strong ignition may override), a hard breaker (flatten beyond
  3.0%, cool down, re-enter smaller), a losing-streak breaker,
  volatility-target entry scaling, and an end-of-window hold that keeps
  winners to the close-sale. A late fallback probe guarantees at least one
  filled trade (the prize-eligibility bar).

The bot mirrors the ledger's exact integer accounting (next-open fills, fee,
percent sizing, pending-order cash reservation) internally, uses no
randomness, no clock and no network, and produces identical decisions on
identical input. Full rationale in [STRATEGY.md](STRATEGY.md).

## Practice-window results

Graded locally with the competition kit (`grade-local`, process driver; the
server grades in its pinned Node 22 image) on the practice window
2026-12-01 → 2026-12-04:

- Score: **1,075,018,337,207 pBTC** (1.0750 BTC-equivalent)
- Final BTC: 1,099,224,702,896 pBTC (+9.92%)
- Worst drawdown: 2.20%
- Trades: 16 (ETH 1, SOL 4, RAY 11), 0 rejected decisions

Reference points on the same window: holding BTC scores exactly
1,000,000,000,000 pBTC but is prize-ineligible (no trades); buying and
holding the best single asset (RAY) scores about 1.09 before its drawdown
penalty. The practice window was two choppy days and one smooth
alt-versus-BTC melt-up day (about +10%); the bot harvested range dips during
the chop, converted the melt-up's dip entries into trend positions, and held
them to the close. The final window is future data and may have no melt-up
at all, so these numbers flatter any long-biased strategy. Parameters were
chosen for robustness across a scenario suite, not to maximize this window:
on a sign-flipped (downtrend) mirror of the practice data the bot scores
0.9953 with a 0.74% drawdown, standalone halves score 1.0030 and 1.0191,
across 150 block-bootstrapped variants (block 24) the median score is 0.9723
with a 90th-percentile drawdown of 4.32%, and ±20% perturbations of every
key parameter keep the practice score between 1.0586 and 1.0752 (no cliffs).
See STRATEGY.md for the full validation summary.

## Run / grade locally

With the competition kit unpacked next to this repository:

```sh
node cli/makefun.mjs grade-local --kit . --bot <path-to-this-repo> --driver docker
```

(On a machine without Docker, `--driver process` runs the bot on the local
Node; the score is the same, only the recorded image digest differs.)

To feed the bot candles by hand:

```sh
echo '{"asset":"ETH","t":1796084100000,"open":"28000000000","high":"28100000000","low":"27900000000","close":"28050000000","volume":"0"}' | node main.ts
# {"action":"hold"}
```

Requires Node 22.18+ (runs the TypeScript entrypoint as-is). No dependencies.

## Files

- `main.ts` — the bot (single file, no imports)
- `STRATEGY.md` — how the bot decides
- `LICENSE` — MIT
- `.makefun/owner.json` — make.fun wallet claim file

ref=weyfgvzj
