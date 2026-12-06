# BTC Ledger — concentrated trend rotation with tiered entries and profit protection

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
percent of total holdings between 20 and 100). It is long-only. Version 8
replaces v7's diversified target weights with **sequential concentration**:
one asset at a time carries most of the book through its strongest leg, then
the proceeds rotate into the next leg. Diversified weights diluted every leg
by the assets that were not moving; concentration captures each leg at full
size, and the entry tiers below are what keep concentration from being
whipsawed in chop.

- **Tiered entries.** Every asset is classified each step. Tier A (market
  thrust: at least two of the three assets up strongly over 2 hours, plus a
  volatility-normalized momentum score) enters toward full size in stages.
  Tier A2 (a confirmed 24-hour trend without full thrust) enters at about a
  quarter size and is promoted to full size when thrust arrives or the
  position is up ~2%. Tier D is a capitulation entry: a 48/96-candle drawdown
  deeper than −3.2% that has started reversing (1-hour bounce with at least
  two assets stabilizing) buys a large probe immediately — in this market the
  strongest legs start from washed-out lows, and waiting for trend
  confirmation gives up the first half of the move. Tier P re-enters pullbacks
  inside established uptrends, and Tier B probes steady grinds that are not
  yet extended. Only the best-ranked candidate enters at a time (capitulation
  probes in different assets may coexist), secondary entries are capped near
  20% while a primary position is open, and adds always reserve 20% cash when
  another asset has a live entry signal, so one leg's scale-up cannot starve
  the next leg's entry.
- **Profit protection.** Once a position is up ~3.9%, a volatility-scaled
  trailing stop (floored at 1.6%) follows its peak. Vertical extension (price
  ~3.7% above the fast EMA after a +4.7% gain, still rising) sells nearly the
  whole position into strength — the shakeout that follows extension is where
  concentrated books give back their gains, and selling into the extension
  both banks the leg and funds the next one. A second, late-window extension
  trim (price ~3.2% above the slow EMA in the last day) cuts exposure before
  end-of-window reversals, since drawdown is marked on every close and an
  exit after the dip cannot un-mark it.
- **Exits and risk shell.** A hard stop (~1.7% for full-size tiers, tighter
  for probes), trend-break and momentum-fade exits, stale-position timeouts, a
  drawdown brake that flattens losers and cools down entries when equity
  drawdown passes ~2.7%, and rotation out of a fading holding into a
  stronger candidate. Late in the window, new entries need a strong trend
  plus a pullback, and winners are held to the close-sale. Sizing respects
  the 20% minimum trade: stranded sub-20% cash is either reserved as a clean
  20% tranche for the next entry or deployed into the current buy.

The bot mirrors the ledger's accounting (next-open fills, 0.3% fee, percent
sizing, pending-order cash reservation) internally, uses no randomness, no
clock and no network, and produces identical decisions on identical input.
Full rationale in [STRATEGY.md](STRATEGY.md).

## Practice-window results

Graded locally with the competition kit (`grade-local`, process driver; the
server grades in its pinned Node 22 image) on the practice window
2026-12-01 → 2026-12-04:

- Score: **1,140,878,261,724 pBTC** (1.1409 BTC-equivalent)
- Final BTC: 1,156,640,243,160 pBTC (+15.66%)
- Worst drawdown: 1.36%
- Trades: 14 (ETH 2, SOL 6, RAY 6), 0 rejected decisions
- Two executions reproduced byte for byte (kit L1 regrade)

That is +0.0459 score over v7 (1.0950, final 1.1130, drawdown 1.62%, 18
trades) with four fewer trades and a shallower drawdown. The practice window was two choppy days and
one broad alt-versus-BTC melt-up day (about +10%); v8's capitulation entries
caught the melt-up's first leg near its lows, the extension trim banked it
near the top, and the proceeds rotated into the second leg. The final window
is future data and may have no melt-up at all; the tier gates, stops and
brake are there for that case. See STRATEGY.md for robustness checks
(sign-flipped mirror window and parameter perturbations).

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

- `main.ts` — the bot (single file, no imports beyond `node:readline`)
- `STRATEGY.md` — how the bot decides
- `LICENSE` — MIT
- `.makefun/owner.json` — make.fun wallet claim file

ref=weyfgvzj
