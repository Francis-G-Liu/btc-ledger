# Strategy — BTC Ledger v6

## The problem in one paragraph

The bot starts with 1 BTC, trades ETH, SOL and RAY quoted in BTC over 288
15-minute steps, pays 0.3% per trade, and every trade is at least 20% of
total holdings. The score is final BTC × (1 − worst drawdown), so a trade
only pays if its expected gain clears the fee, the 20% granularity, and the
drawdown it can add. The bot is long-only (the ledger has no shorts) and is
built around selectivity first, capture second. It mirrors the ledger's exact
integer accounting internally — next-open fills, the 0.3% fee,
percent-of-holdings sizing, pending buys reserving cash — so its equity
estimate tracks the official one and its decisions are identical across runs.

## Signals

All signals are computed from closes. Per asset, each step:

- **Momentum score**: `0.55 · r12/(σ√12) + 0.45 · r4/(2σ)`, where r12/r4 are
  3-hour/1-hour returns and σ is the 24-candle volatility of log returns
  (floored). Dividing by volatility puts the three assets on one scale.
- **Cross-section** (previous step's snapshot, so every asset in a step is
  judged on the same information): average r4, average r12, breadth (how many
  assets have r4 > 0), average r32, average efficiency ratio.
- **Efficiency ratio** (ER): |net move| / path length over 16 or 32 candles —
  near 1 for a clean trend, near 0 for chop.
- **Dip depth**: 48-candle mean (32 early on) over the current close, minus 1.

## Entries

### Ignition sleeve (trend births)

- **Strong ignition**: average r4 ≥ +1.0%, average r12 ≥ +0.4%, breadth ≥ 2.
  Assets with score ≥ 0.8 and an efficiency gate (average ER ≥ 0.28 or own
  ER ≥ 0.35) enter staged at up to 30% toward their target weight.
- **Weak ignition** (average r4 ≥ +0.8%, average r12 ≥ +0.3%, breadth ≥ 2)
  and **own thrust** (own r4 ≥ +1.5% with market support) open 20% probes.
  Probes upgrade to full ignition positions when strong ignition fires.
- **Reclaim**: within 10 steps of an exit, a close back above the exit peak
  with score > 1.6 under strong ignition re-enters at 30%.
- **Target weights**: `max(score − 0.1, 0)^0.75 · √(0.0035/σ)`, leader ×2.2,
  normalized to 99% exposure under ignition (75% otherwise), capped at 55%
  per asset with the excess redistributed. Adds move the position toward its
  target (at most 40% per add, at least 25% when far below target with a
  strong score) under confirmation gates: young positions need market thrust
  and score; older ones need score, a non-negative 1-hour return and a small
  profit; converted dips must first prove a +1.2% gain. A cash reserve keeps
  20% of holdings free while another asset is far below its target, and
  stranded sub-20% cash is deployed into the current buy.
- **Trend sleeve**: a persistent high-score trend (score ≥ 2.0 with momentum,
  efficiency and EMA conditions for 2 steps) or a steady grind (96-candle
  return > +1.2%, 32-candle ER > 0.4, r4 > +0.3%, EMA12 > EMA32) enters at up
  to 25% and adds toward target while the grind persists.

### Dip sleeve (range mean reversion)

- **Regime**: 32/48/96-candle returns bounded (|own| < 4%, |average| < 2.5%),
  portfolio exposure and total dip exposure below 65%, market average r12
  above −1.6% (no dip-buying in freefall), own volatility at most 0.6%.
- **Arming**: depth at least max(1.0%, 2.2σ) arms the dip for 3 steps; the
  armed (peak) depth is remembered, so entry can fire on the bounce candle
  that collapses the current depth.
- **Entry**: while armed, the fall must pause (2-candle return not deeply
  negative with an uptick, or a deep dip with a mild 2-candle return), the
  score must be above −1.6 (and above −0.3 for shallow current depth, so
  stale bounces are skipped), size is 55/50/45/40% by armed depth under a
  joint 80% dip budget, and a portfolio drawdown above 0.5% blocks entry
  unless the dip is deep (armed depth ≥ 1.8%).
- **Averaging-down add**: a dip position that deepens at least 0.6% beyond
  its armed depth within 16 steps (without stopping out) buys one more 20%
  tranche at the better price, while total exposure stays under 75% and the
  market average r12 is above −1.6%.

## Exits

Shared shell (all non-dip positions), in order: hard drawdown breaker (below),
a volatility-scaled hard stop (2.5% floor, up to 3.5%; 1.2% for probes),
shock exits (30-minute return below −3.2% exits fully; 15-minute below −1.8%
or 30-minute below −2.6% halves, a second shock exits), a derisk follow-up
(two steps after a halving, weak momentum exits the rest; a recovery
re-arms), a volatility-scaled trailing stop (3.5σ clamped to 1.7–2.6%, plus a
deeper full-exit band; tightened to 1.5% once a position's peak gain passes
+7%, so a large winner that rolls over locks in half early instead of riding
the full band down), a breakeven lock (peak gain above +2% given back to
+0.3% with a weak score exits), fast-fail (age ≥ 4, losing, score < 0.8,
r12 < +1.2%), stall (age ≥ 14, gain < +0.6%, score < 0.8), a graduated
rollover profit-take (gain > +1.2%, r4 < 0, score < 0.65, r12 < +1.6% and a
price gate, two steps running, halves then exits), trend decay (score < 0
twice with r12 < 0), a 48-step time stop, and rotation out of a fading
holding when a flat asset scores above 1.8. Pullback adds buy a 1.5% dip
inside a winning trend.

Dip exits: a volatility-scaled stop (max(1.3%, 3σ), capped 1.6%), conversion
to a trend position on thrust (score > 1.5 with r4 > +1.2% and breadth, or
score > 1.2 with r4 > +0.8%, positive average r12, breadth ≥ 2 and gain
below +1.0% — an already-profitable dip is harvested instead), profit at
+2.6% or a mean touch above +1.4%, a time exit when the bounce is spent
(deferred while momentum is turning up), and a regime-break exit when the
market average r12 falls below −1.6%.

## Risk shell

- **Soft breaker**: drawdown beyond 2.2% blocks entries and adds; strong
  ignition with score ≥ 1.2 may override, and winning adds (gain > +1.5%,
  score > 1.2) may proceed.
- **Hard breaker**: drawdown beyond 3.0% flattens everything, cools down 32
  steps, resets the drawdown peak, and re-enters at 60% size for 64 steps.
- **Losing-streak breaker**: two consecutive losing non-dip exits cool entries
  for 24 steps (strong ignition overrides).
- **Volatility targeting**: when average 24-candle volatility exceeds 0.32%,
  entry sizes scale by 0.32%/volatility.
- **Cooldowns**: 3 steps after an exit (6 after a losing one; 3/8 for dips).
- **End of window**: no new entries from step 274; from step 262 positions
  hold to the close-sale (only the hard stop, shock-full and hard breaker
  exit), with adds allowed on strong scores before step 280. One exception:
  in the last 20 steps (from step 268) a winning position (gain > +5%)
  stretched more than 1.2% above its 12-candle EMA sells half into strength,
  once per position — with no time left to recover a late drawdown, banking
  half of an extended winner costs little final BTC and caps the drawdown
  term. After any position has trimmed, late adds stop portfolio-wide, so
  the freed cash is not re-levered into another asset.
- **Fallback**: if nothing has filled by step 250, the relatively strongest
  asset gets a 20% probe (EMA and momentum conditions until step 272, then
  unconditional), guaranteeing the at-least-one-trade prize bar.

## Validation

Parameters sit on broad plateaus, chosen against a scenario suite rather than
the practice window alone (local simulator mirroring the kit's ledger;
grade-local confirms the same numbers):

- Practice window: score 1.0918, final 1.1098 BTC, worst drawdown 1.62%,
  18 trades. Two grader executions reproduced byte for byte.
- Sign-flipped mirror (every return negated): score 1.0079, final 1.0174,
  drawdown 0.92% — the bot mostly stands aside in a downtrend and harvests
  mirror dips.
- Standalone halves: 1.0051 / 1.0154. Standalone thirds: 0.9965 / 0.9826 /
  1.0303 (the middle third starts cold at the day-2 spike).
- 150 block-bootstrapped variants (24-step joint blocks, real bot): median
  score 0.9780, 90th-percentile drawdown 4.51%, 29% of variants score at
  least 1.0 (the previous version: median 0.974, 22%).
- Synthetic regimes (iid-noise paths): medians near 0.95 with a
  90th-percentile drawdown near 5.2%. Synthetic returns are iid noise, which
  denies the dip sleeve the short-horizon mean reversion real pool prices
  show, so these medians are pessimistic for it; they mainly bound the
  drawdown tail.
- Noise and alignment checks on the practice window (real bot, local
  grader): adding 5bp / 15bp Gaussian noise to every close (20 seeds each)
  gives median scores 1.0819 / 1.0624 — the score degrades gracefully rather
  than depending on exact prints. Starting the window 4/8/16/32 steps late
  scores 1.0819 / 1.0822 / 1.0530 / 1.0520. Permuting the asset labels scores
  1.0918–1.0919 (the bot is label-invariant up to tie-breaks).
- Parameter sensitivity: ±20% moves of every parameter revised in this
  version keep the practice score within [1.0766, 1.0942] and the mirror
  within [0.9611, 1.0075] — plateaus, not cliffs. The revised set: ignition
  thrust bars slightly lower (earlier trend-birth capture), leader boost 2.2
  with a lower soft threshold and larger adds (faster concentration into the
  strongest asset), dip sizes 55/50/45/40% under an 80% budget and 65%
  exposure cap (more range harvesting per dip), dip profit +2.6% / mean
  touch +1.4% / stop floor 1.3% / score floor −1.6 (let confirmed bounces
  run slightly longer), volatility-target reference 0.32% and trail
  3.5σ clamped to 1.7–2.6% (tighter tail control in noisy tapes).
  Alternatives that scored worse on the suite and were rejected: target-gap
  rotation swaps and a portfolio trailing derisk (both churned: practice
  1.066–1.080), faster dip recycling (1.075), an 8-hour term in the momentum
  score (mirror fell to 0.983), and earlier end-of-window holds (1.080).

The known weakness is a steady, low-thrust grind: ignition bars need thrust,
so a slow melt-up is captured late and partially by the trend sleeve. That is
the deliberate price of not chasing single-asset spikes in chop.
