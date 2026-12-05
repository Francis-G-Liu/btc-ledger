# Strategy

## Goal

The score is final BTC × (1 − worst drawdown). That multiplier makes capital
preservation worth more than aggression: ending at 1.05 BTC after a 10%
drawdown (0.945) loses to 1.02 BTC with a 1% drawdown (1.0098). The bot is
long-only (the ledger has no shorts) and profits only when an asset
outperforms BTC. Every trade moves at least 20% of holdings and pays a 0.3%
fee, so a false signal is expensive: the bot is built around selectivity
first and capture second.

Version 3 keeps the v2 selectivity stack and adds six mechanisms, each aimed
at a measured v2 leak: trend births were detected about 4 steps late
because the 6-hour efficiency ratio and the 32-candle breakout lag a
common-factor ignition; capital was spread by accident of decision order
instead of by relative strength; stop-outs in continuing trends were never
repaired; the single 2% flattening circuit breaker forced exits at dip
bottoms; trailing stops near the window end forfeited the final leg to
noise dips; and high-volatility chop churned fees. The mechanisms are
market-thrust waivers, relative-strength concentration with a satellite
slot, reclaim re-entry, a two-tier breaker, an end-of-window hold, and
stronger volatility scaling with a longer losing-exit cooldown.

## Entry (all conditions must hold, for 3 consecutive steps)

- **Trend state**: EMA(3) above EMA(12) with a spread of at least 0.4%, and
  price above EMA(12).
- **Smoothness**: Kaufman efficiency ratio over 24 candles (6h) at least 0.25
  for the asset and at least 0.22 on cross-asset average. The efficiency
  ratio (|net move| / sum of |step moves|) is high in a smooth trend and low
  in chop, which is what separates a real melt-up from a two-day oscillation
  full of brief, efficient-looking false trends.
- **Momentum**: +0.4% or more over 12 candles (3h), confirmed by +0.05% or
  more over 6 candles.
- **Breakout**: price at least 0.05% above the highest of the prior 32
  closes.
- **Regime**: 96-candle (24h) momentum not negative for the asset, and above
  −0.5% on cross-asset average.
- **Breadth**: all three assets (ETH/SOL/RAY) in an EMA uptrend — relative
  moves versus BTC are largely a common factor, and single-asset trends in
  the practice data were mostly noise.
- **Persistence**: the full signal must hold for 3 consecutive steps before
  the bot buys. False trends rarely stay this strong for 45 minutes; real
  ones do. A qualified asset blocked only by a capital or slot gate stays
  primed at 2 of 3 instead of re-proving persistence from scratch.
- **Market-thrust waivers**: when the cross-asset average 12-candle momentum
  is at least +1.5%, the two slowest conditions relax, because a
  common-factor thrust is already established and they only add lag: the
  6-hour efficiency ratio may be substituted by a 3-hour efficiency ratio of
  at least 0.35 over a 6-hour ratio of at least 0.15 (and the average by a
  mean 3-hour ratio of at least 0.30), and the breakout may be substituted
  by own 12-candle momentum of at least +2%. Single-asset spikes do not
  raise the cross-asset average to +1.5%, so they stay blocked by the full
  stack.
- **Risk gates**: portfolio drawdown below the 2.2% soft breaker, per-asset
  cooldown elapsed, total exposure below 95%, at least 28 candles of
  history, and not in the last 6 steps of the window.

## Concentration, satellites, rotation

Assets are ranked by 12-candle momentum on the previous step's
cross-section (all assets aligned, so within-step decision order cannot
distort the ranking). A qualifier within 1% of the leader's momentum is
near-leader and enters at full size. A weaker qualifier is a satellite: it
enters at 20% only, into a single satellite slot (total satellite exposure
below 15%), and only once the leader position is up at least 1.5% — or
exposure is still below 25%, or it was switched in. A satellite candidate
that beats the held satellite by more than 1% over 12 candles switches the
slot: the held satellite is sold and the candidate buys with its cooldown
waived. Satellites pyramid only once the leader position is gone or they
have become near-leader themselves. After a winning exit of a main
(non-satellite) position, a 6-step rotation window treats the top-2 assets
by momentum as near-leader, so capital rotates into the next leg at full
size without waiting for the stale leader's momentum to decay.

## Sizing and pyramiding

Entry size is 45% of total holdings, scaled down with relative volatility
(32-candle volatility against a 0.3% reference, exponent 0.7, down only),
multiplied by 1.15 when all three assets trend up (clamped to [20%, 55%]).
Up to three pyramid adds of 30% follow on a gain ladder: each add needs the
price 0.2% further above the entry close than the previous rung and 3-hour
momentum still positive, at least 2 steps after the previous add (1 step
during market thrust). A trend that keeps working therefore reaches
near-full exposure within a few steps, while a signal that stalls stays a
single entry with a hard stop under it. Buys are checked against the bot's
mirrored BTC balance (net of pending buys) so orders are not rejected for
insufficient BTC.

## Exit (any condition triggers a full sale)

- **Trailing stop**: close falls 2–3.5% below the peak close since entry
  (4.5× current volatility, clamped). The stop tightens as the position's
  gain grows — by 0.25× the peak gain, down to a 0.8% floor — so a mature
  winner gives back less of its profit, which is what the drawdown
  multiplier rewards.
- **Hard stop**: close 2% below the entry close, regardless of the peak.
- **Trend break**: EMA(3) falls 0.1% below EMA(12).
- **Momentum roll-over**: 20-candle momentum below −1%.
- **Efficiency collapse**: efficiency ratio below 0.2 after at least 16
  steps held (the trend has turned to chop).
- **Rotation**: the holding's 20-candle momentum is negative and another
  asset beats it by more than 1.4% over the same span.
- **Time stop**: held 96 steps (24h) without gaining 0.2% over the entry
  close.
- **Circuit breaker (two tiers)**: drawdown beyond 2.2% blocks new entries
  and adds for 12 steps; beyond 2.8% flattens everything. When a breaker
  expires, the drawdown peak resets to the current equity, so the bot can
  trade again afterwards instead of being locked out by a stale peak.
- **End-of-window hold**: from step 264 the trailing and trend exits disarm
  — the ledger sells open positions at the latest close anyway, so exiting
  into a late noise dip only forfeits the final leg. Only a 3% hard stop
  under the entry, a 2.5% drop from the peak close, or the hard breaker can
  exit, which still bounds a genuine late crash.

After an exit the asset cools down for 3 steps, or 24 steps if the exit was
below the entry close (losing signals cluster in chop; winning exits do
not).

## Reclaim re-entry

Within 10 steps of an exit, two consecutive closes back above the exit peak
— with market thrust present and the asset at or near the momentum lead —
re-enter at 40%. A stop-out on a two-candle shakeout inside a continuing
trend is repaired at the reclaim instead of missing the recovery leg; the
two-close confirmation and the leader gate keep single-candle bounces in
chop from re-entering.

## Prize-eligibility fallback

An entry with no filled trade ranks below every trader. If no trade has
filled by step 240, the bot probes the relatively strongest asset with a
minimum 20% buy under loosened conditions (EMA uptrend, 3-hour momentum
above −0.2%), and unconditionally at step 270. Probe positions carry a tight
1.2% trailing stop, bounding the cost of eligibility to a fraction of a
percent. In every validation scenario below the fallback kept the entry
prize-eligible.

## Accounting mirror and determinism

The bot reproduces the ledger's exact integer accounting internally: orders
fill at the next candle's open (rejected if the asset has no candle then),
buys spend a floored percent of total holdings with the 0.3% fee taken from
the spend, sells of 100% close the whole position. Its equity and drawdown
estimates therefore track the official curve closely enough for the circuit
breaker. There is no randomness, no clock dependence, and no network use:
identical input produces identical decisions (the local grader's two runs
reproduce byte for byte).

## Validation

Parameters were chosen on a broad plateau, not a sharp optimum: perturbing
each key parameter ±20% one at a time leaves the practice score unchanged
for most, degrades it gracefully for the rest (worst case 1.0078, for a
+20% trailing-stop volatility multiplier), and never collapses it. Two
parameters are load-bearing for the downtrend guardrail and are kept at
their v2 values for that reason: the 3-step persistence (2 steps would drop
the mirrored score to 0.9843) and the 0.22 average efficiency floor (0.176
would drop it to 0.9776). The strategy was tuned against a scenario suite,
not just the practice window:

- **Practice window** (2026-12-01 → 12-04): score 1.0692, final 1.0897
  BTC, worst drawdown 1.88%, 9 trades, 0 rejected decisions. The window was
  two choppy days and one smooth +10% melt-up day; the bot sat out the chop,
  entered the melt-up about 4 steps earlier than v2, concentrated in the
  leader, rotated into the second leg, and held it to the close.
- **Mirrored window** (returns sign-flipped, a downtrend): score 0.9981,
  drawdown 0.10% — identical to v2; the selectivity stack keeps the bot
  almost flat.
- **Time-reversed window**: score 0.9938, identical to v2.
- **Sub-windows** (halves, thirds, quarters run standalone): scores between
  1.0000 and 1.0422; no chunk loses badly against v2 (worst chunk −0.004).
- **Block-bootstrapped variants** (60 resampled windows each at block 48 and
  block 16): median scores 1.0095 and 0.9835 (v2: 1.0089 and 0.9881), 10th
  percentiles 0.9897 and 0.9549 (v2: 0.9837 and 0.9403), worst drawdown
  across the block-48 set 3.31% (v2: 3.62%).
- **Synthetic regimes** (seeded factor models, medians of 3 seeds):
  downtrend 0.9818 (v2 0.9853), high-volatility chop 0.9716 (v2 0.9600),
  slow uptrend 0.9765 (v2 0.9848), V-shape 0.9741 (v2 0.9930), late crash
  0.9963 (v2 1.0099), melt-up then crash 1.0295 (v2 1.0278), melt-up held
  1.0567 (v2 1.0348). The synthetic windows run at roughly triple the
  practice window's 15-minute volatility, so both bots lose there; v3 trades
  a little of that stress performance for materially better capture when a
  genuine common-factor trend exists, which is the regime the practice
  window (same pools, adjacent week) actually shows.

The final window (2026-12-11 → 12-14) is future data and may look very
different from the practice window — in particular it may have no melt-up
day at all. The design bets on selectivity and drawdown control rather
than on any specific regime: in a flat or falling final window the expected
outcome is a score near 1 with a shallow drawdown, and in a trending one
the concentration, pyramiding and rotation capture most of the move. See
README.md for practice-window numbers.
