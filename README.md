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
percent of total holdings between 20 and 100). It is long-only and built
around selectivity first, capture second:

- **Entry** only on a smooth, broad, persistent uptrend versus BTC: EMA(3)
  above EMA(12) by ≥ 0.4%, efficiency ratio (6h) ≥ 0.25 for the asset and
  ≥ 0.22 on cross-asset average, 3-hour momentum ≥ +0.4%, a breakout over the
  prior 32 closes, 24-hour momentum not negative, all three assets trending
  up — and the whole signal holding for 3 consecutive steps. When the
  cross-asset average 3-hour momentum is at least +1.5% (a common-factor
  thrust), the two slowest conditions relax — the 6-hour efficiency ratio may
  be substituted by a strong 3-hour one, and the breakout by strong own
  momentum — so trend births are caught about 4 steps earlier while
  single-asset spikes stay blocked.
- **Concentration**: assets are ranked by 3-hour momentum on the previous
  step's cross-section. Near-leader qualifiers enter at full size; weaker
  ones enter only as 20% satellites, one satellite slot at a time, once the
  leader position is profitable, and a much stronger candidate switches the
  slot. After a winning leader exit, a 6-step rotation window lets the top-2
  assets enter at full size.
- **Sizing** 45% of holdings, scaled down in high volatility (0.3% reference,
  exponent 0.7), boosted 1.15× when all three assets trend up, capped at 95%
  total exposure, with up to three 30% pyramid adds on a gain ladder (each
  rung 0.2% higher, one step apart during market thrust).
- **Exit** on a volatility-scaled trailing stop (2–3.5%, tightening as the
  gain grows), a 2% hard stop under the entry, an EMA trend break, a momentum
  roll-over, an efficiency-ratio collapse, rotation into a much stronger
  asset, a 24-hour stale-position time stop, or a two-tier drawdown circuit
  breaker (beyond 2.2% new entries and adds block for 12 steps; beyond 2.8%
  everything flattens; the drawdown peak resets on expiry so the bot is
  never locked out for the rest of the window). From step 264 the trailing
  and trend exits disarm — only a 3% hard stop, a 2.5% drop from the peak
  close, or the hard breaker can exit — so late noise dips do not forfeit
  the final leg.
- **Reclaim re-entry**: two consecutive closes back above an exit peak under
  market thrust, at or near the momentum lead, re-enter at 40% — repairing a
  shakeout stop-out instead of missing the recovery leg.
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

- Score: **1,069,203,055,340 pBTC** (1.0692 BTC-equivalent)
- Final BTC: 1,089,655,822,870 pBTC (+8.97%)
- Worst drawdown: 1.88%
- Trades: 9 (ETH 1, SOL 4, RAY 4), 0 rejected decisions

Reference points on the same window: holding BTC scores exactly
1,000,000,000,000 pBTC but is prize-ineligible (no trades); the kit's
one-candle momentum baseline scores about 0.62 BTC-equivalent with a 21%
drawdown. The practice window was two choppy days and one smooth
alt-versus-BTC melt-up day (about +10%); the bot sat out the chop, entered
the melt-up about 4 steps earlier than its predecessor, concentrated in the
leader, rotated into the second leg, and held it to the close. The final
window is future data and may have no melt-up at all, so these numbers
flatter any long-biased strategy. Parameters were chosen for robustness
across a scenario suite, not to maximize this window: on a sign-flipped
(downtrend) mirror of the practice data the bot scores 0.9981 with a 0.10%
drawdown, on time-reversed data 0.9938, on standalone halves/quarters
between 1.0000 and 1.0422, and across 60 block-bootstrapped variants
(block 48) the median score is 1.0095 with the worst drawdown at most
3.31%. See STRATEGY.md for the full validation summary.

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
