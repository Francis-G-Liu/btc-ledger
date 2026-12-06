# Strategy — BTC Ledger v8

## Objective and market facts

Score = final BTC × (1 − worst drawdown), floored once. Three facts drive
the design:

1. **Drawdown is marked on every step's close equity.** An exit after a dip
   cannot un-mark the dip, so drawdown control has to come from *exposure
   before the dip* (trims into extension, position caps), not from faster
   stops after it.
2. **Trades are coarse and costly.** Every trade is 20–100% of total holdings
   and costs 0.3%. Frequent small rebalancing bleeds fees and strands
   sub-20% cash that cannot trade at all. The bot therefore trades rarely
   (11 trades on the practice window) and manages cash granularity explicitly.
3. **The three assets move as one factor with idiosyncratic legs.** On the
   practice window, lagged cross-correlations offered no usable lead-lag, and
   inter-asset gaps averaged ~0.01%. The money is in capturing the strongest
   asset's leg at full size, banking it at extension, and rotating — not in
   cross-asset arbitrage or diversified weights (v7's target weights diluted
   each leg; concentration with strict entry gates scored +0.037 more).

## Indicators

Per asset, from BTC-quoted closes: fast/slow EMAs (12/58), returns over
12/48/96 candles, a volatility-normalized momentum score
(`0.74·r12/(σ√12) + 0.79·r100/(σ√100)`, σ = mean absolute log return over 32
candles, plus a Donchian-breakout bonus), and a rank score
(`r24 + 0.4·r48 + 0.3·r100`) used to pick the single best candidate.

## Entry tiers

- **A — thrust.** At least two assets with 2-hour returns above +1.29%, own
  3-hour return above +0.74%, score above 1.10, 25-hour return above −0.52%,
  price above a rising slow EMA. Enters toward 100% in stages (73% first).
- **A2 — confirmed trend.** 24-hour return above +2.92%, 3-hour return above
  +2.28%, score above 1.36. Enters near 26%, promotes to full size on thrust
  or a +2.18% position gain.
- **D — capitulation.** 48- or 96-candle drawdown below −3.21% within the
  last 9 steps, price still at/below the slow EMA, 1-hour bounce above
  +0.58%, 2-hour return above −0.2%, and at least two assets stabilizing
  (1-hour return above +0.3%). Buys a large probe (up to ~79%) immediately;
  promotes to a full trend position once the 3-hour return exceeds +1.5%.
  Capitulation entries in different assets may coexist.
- **P — pullback re-entry.** 24-hour return above +3.05% with a 1-hour dip
  below −0.73% and score above 0.44.
- **B — grind probe.** Strong 12.5-hour or 24-hour trend, score above 2.12,
  slow-EMA slope positive, not yet extended (price <1.03% above fast EMA,
  1-hour return <0.69%). Small probe, promotes on a +1.15% gain.

Entries are best-candidate-only (by rank score), capped near 20% while
another position is open, blocked during drawdown-brake cooldowns and after
a short post-exit cooldown (shortened when the asset's 24-hour trend is
strong, so a sold winner can be re-bought on its next leg). In the last
~7 hours, entries additionally need a 3-hour return above +2% with a
pullback — no chasing the final print.

## Position management

- **Scale-up.** Positions add toward their tier target (100% for A, 26% for
  A2, 42% for profitable probes) when the gap exceeds a 15% band, the
  position is not down more than 0.4%, and — critically — a clean 20% cash
  tranche is reserved whenever another asset has a live A/A2/P signal.
- **Dip adds.** A full-size position in a strong 24-hour trend that dips
  >0.5% in an hour above its slow EMA buys one more tranche.
- **Profit-protect trail.** Above +3.89% gain, exit if price falls 1.62%
  (volatility-scaled, capped at 1.92%) from its peak; the trail widens late
  in the window so end-of-window noise does not shake out winners.
- **Extension trim.** Above +4.71% gain, held ≥12 steps, price >3.73% above
  the fast EMA and still rising >2.01% per hour: sell ~98% of the position
  into strength. This is the single most valuable rule on the practice
  window — it banked the first melt-up leg within a step of its top and
  funded the second leg.
- **Late extension trim.** In the last 20 steps, a position up >3.5% and
  >3.2% above its slow EMA trims ~65% (repeatable after 8 steps, with adds
  blocked for 8 steps after a trim so the freed cash is not immediately
  re-risked into the same dip). Because drawdown is marked on closes,
  trimming before a final-window reversal is the only way to keep the dip
  out of the equity curve; the trimmed tranche is typically re-bought into
  the dip it dodged.

## Exits and risk shell

Hard stop −1.68% (full-size tiers) / −0.93% (probes) / −0.5%
(capitulation entries, whose thesis dies fastest); trend exit below the
slow EMA with a negative 3-hour return; fade exit below the fast EMA with
both 2- and 3-hour returns negative; an A2 fade exit that banks a trend
probe once its peak gain passes +0.8% and momentum rolls over, instead of
riding it back to breakeven; stale exits for positions that go
nowhere (52 steps, or 32 for capitulation entries still underwater); a
drawdown brake that flattens losing positions and blocks entries for 12
steps when equity drawdown exceeds 2.70%; rotation out of a fading holding
into a clearly stronger candidate. Losing exits are suppressed late in the
window (the close-sale is near and stops there mostly realize noise), while
profit-protect and extension rules stay active.

## Sizing and the 20% floor

Trade percent is computed from desired spend with the ledger's exact
semantics (percent of total holdings at decision time, fill at next open).
If leftover cash would land in the stranded 5–20% band, the trade is resized
to leave either a clean 20% tranche for the next entry or almost nothing —
stranded cash earns nothing and cannot trade.

## Validation

- Practice window (kit `grade-local`, process driver): score 1.1409, final
  1.1566 BTC, worst drawdown 1.36%, 14 trades, 0 rejected decisions; two
  executions byte-identical (kit L1 regrade).
- Sign-flipped mirror window (prices inverted, so the melt-up becomes a
  crash): score 0.9568, final 0.9782 BTC, worst drawdown 2.18% — in a
  mirrored crash the bot loses about 2%, it does not blow up. Capitulation
  entries are regime-gated (blocked in deep freefall, sized down when the
  washout is shallow or the book is already in drawdown, and cooled down
  for 24 steps after a losing capitulation exit).
- Parameter perturbations (all float thresholds jittered ±10%
  simultaneously, 60 trials): worst score 1.0245, median 1.0907, worst
  drawdown 3.62% — degradation is smooth, no cliff.
- v7 comparison on the same window: 1.0950 / 1.1130 / 1.62% / 18 trades.

The final window is unseen future data. Nothing here assumes a melt-up: in a
flat or falling window the tiers mostly stay silent, stops cap each probe's
loss near 1–2%, and the brake keeps worst drawdown near its trigger.
