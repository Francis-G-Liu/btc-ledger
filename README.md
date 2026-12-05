# BTC Ledger — drawdown-aware trend bot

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
percent of total holdings between 20 and 100). It is long-only and
drawdown-aware:

- **Entry** only on a confirmed multi-hour uptrend versus BTC: EMA(8) above
  EMA(32), 8-hour momentum ≥ +1.2%, price within 0.2% of its 16-hour high,
  24-hour momentum not negative, and at least two of the three assets trending
  up.
- **Sizing** 40% of holdings, scaled down in high volatility, capped at 85%
  total exposure, with one 25% add-on when momentum strengthens past +2%.
- **Exit** on a volatility-scaled trailing stop (2.5–5%), an EMA trend break, a
  momentum roll-over, a 24-hour stale-position time stop, or a 2.5% portfolio
  drawdown circuit breaker that flattens everything for 24 steps.
- **Fallback probe**: if no trade has filled by step 240, a minimum-size probe
  on the relatively strongest asset (tight 1.2% stop) guarantees the
  at-least-one-trade prize-eligibility bar.

The bot mirrors the ledger's exact integer accounting (next-open fills, fee,
percent sizing) internally, uses no randomness, no clock and no network, and
produces identical decisions on identical input. Full rationale in
[STRATEGY.md](STRATEGY.md).

## Practice-window results

Graded locally with the competition kit (`grade-local`, process driver; the
server grades in its pinned Node 22 image) on the practice window
2026-12-01 → 2026-12-04:

- Score: **1,016,872,231,400 pBTC** (1.0169 BTC-equivalent)
- Final BTC: 1,040,881,964,030 pBTC (+4.09%)
- Worst drawdown: 2.31%
- Trades: 10 (ETH 2, SOL 1, RAY 7), 0 rejected decisions

Reference points on the same window: holding BTC scores exactly
1,000,000,000,000 pBTC but is prize-ineligible (no trades); the kit's
one-candle momentum baseline scores about 0.62 BTC-equivalent with a 21%
drawdown. The practice window's last day was a broad alt-versus-BTC rally, so
these numbers flatter any long-biased strategy; the final window is future
data and may look very different. Parameters were chosen for robustness across
downtrend-mirror and resampled variants of the practice data, not to maximize
this window.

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
