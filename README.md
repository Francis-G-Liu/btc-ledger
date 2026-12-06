# BTC Ledger v9 — dip-to-trend concentration bot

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
concentration-first: most of the time it holds one position, sized large
enough that the 0.3% fee and the 20% minimum trade do not dilute the edge.

- **Dip sleeve**: an asset that falls below its 32/48-candle mean arms a dip
  entry. Entry waits for the fall to pause, requires a non-freefall regime
  (breadth ≤ 1, bounded average returns, volatility cap), and sizes by armed
  depth and regime (95% for clean low-volatility dips, 75%/52% otherwise,
  40% at extreme depth). Early in the window, before full-history indicators
  exist, dips additionally require a market-wide dip (armed depth ≥ 1.4% and
  average 12-candle return ≤ −0.5%). A dip stops out at a volatility-scaled
  stop, takes profit at +2.4% (or +1.5% into a weak regime), may average down
  once, and — the core of the strategy — **converts into a trend position**
  when the bounce becomes a trend birth (24-candle return ≥ +1.2%, close
  above the 24-candle EMA, rising 8-candle return, positive market average).
- **Trend sleeve**: converted dips and thrust entries are held with wide,
  few exits so melt-up pullbacks do not churn the position: a converted-dip
  rollover trim (half sold when an aged converted dip stalls), a breakeven
  lock, a graduated young-position trail, a wide 3–5.5% trail, trend-break
  and leadership-rotation exits. Winners are added to on confirmation and on
  pullbacks; trimmed winners are bought back only on pullbacks or fresh
  thrust while the asset still leads.
- **Thrust basket**: common-factor thrust (average 4-candle return ≥ +0.7%,
  average 12-candle return ≥ +0.2%, breadth ≥ 2, average 24-candle return
  ≥ +1.5%) lets any strongly-thrusting asset enter at 46%, not only the
  leader. This is what rotates freed cash into fresh legs after a parabolic
  exit. A stretched winner (gain > +4.5% and > 1.3% above its 6-candle EMA)
  trims half; extreme parabolic exhaustion (gain > +8.5%, stretch > 2%)
  exits fully.
- **Risk shell**: hard stop −3%, shock exits on 30-minute drops, a portfolio
  drawdown breaker beyond 4.5%, entry soft-block beyond 3% drawdown,
  losing-streak size scaling (×0.45 after two recent losing exits, ×0.30
  after three), volatility-scaled entry sizes, exit cooldowns (12 steps
  after a > +8% exit), an endgame (from step 262) that holds winners to the
  close-sale except for a late spike trim (from step 270, a winner up > 2%
  with a > 1.7% 4-candle spike sells half), and a late fallback probe that
  guarantees at least one filled trade.

The bot mirrors the ledger's exact integer accounting internally (next-open
fills, the 0.3% fee, percent-of-holdings sizing, pending buys reserving cash,
stranded sub-20% cash deployed into the current buy), uses no randomness, no
clock and no network, and produces identical decisions on identical input.
Full rationale in [STRATEGY.md](STRATEGY.md).

## Practice-window results

Graded locally with the competition kit (`grade-local`, process driver; the
server grades in its pinned Node 22 image) on the practice window
2026-12-01 → 2026-12-04:

- Score: **1,139,503,963,471 pBTC** (1.1395 BTC-equivalent)
- Final BTC: 1,162,126,719,191 pBTC (+16.21%)
- Worst drawdown: 1.95% (19,466 millionths)
- Trades: 15 (ETH 3, SOL 2, RAY 10), 0 rejected decisions, fees
  29,411,525,656 pBTC
- Two executions reproduced byte for byte (kit L1 regrade);
  `action_log_sha256 276ebe467eeffd16e6b4287ed373c91e98b1a93c73ece6e3d30dd27c604fbcd7`

Robustness checks on the same window (local simulator mirroring the kit's
ledger; its practice score and final BTC match grade-local exactly):

- Sign-flipped mirror (every return negated): score 0.9807, final 0.9971,
  worst drawdown 1.64%, 10 trades — the bot mostly stands aside in a
  downtrend and harvests mirror dip bounces.
- Parameter perturbation (32 one-at-a-time moves of headline thresholds and
  sizes): worst practice score 1.0883 (dip→trend conversion threshold
  1.2% → 1.4%); a combined adverse set (conversion 1.4%, basket 46% → 38%,
  dip sizes scaled down, wider young trail) scores 1.0861 with mirror
  0.9815. See STRATEGY.md for the full table summary.

The practice window ended in an alt-versus-BTC melt-up (about +10% in the
last day), which flatters any long-biased strategy; the final window is
future data and may have no melt-up at all. The bot's parameters were chosen
against the mirror and perturbation checks above, not only to maximize this
window.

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
