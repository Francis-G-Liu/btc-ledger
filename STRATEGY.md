# Strategy

## Goal

The score is final BTC × (1 − worst drawdown). That multiplier makes capital
preservation worth more than aggression: ending at 1.05 BTC after a 10%
drawdown (0.945) loses to 1.02 BTC with a 1% drawdown (1.0098). The bot is
long-only (the ledger has no shorts) and profits only when an asset
outperforms BTC. Every trade moves at least 20% of holdings and pays a 0.3%
fee, so a false signal is expensive: the bot is built around selectivity
first and capture second. It trades only when a trend is smooth, broad and
persistent, then pyramids quickly so a confirmed trend is held near full
exposure while a false signal costs only the initial entry.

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
  ones do.
- **Risk gates**: portfolio drawdown below the 2% circuit breaker, per-asset
  cooldown elapsed, total exposure below 95%, at least 28 candles of
  history, and not in the last 6 steps of the window.

## Sizing and pyramiding

Entry size is 45% of total holdings, scaled down with the square root of
relative volatility when 15-minute volatility (32-candle) exceeds 0.4%, and
multiplied by 1.15 when all three assets trend up (clamped to [20%, 55%]).
Up to three pyramid adds of 30% follow on a gain ladder: each add needs the
price 0.2% further above the entry close than the previous rung and 3-hour
momentum still positive, at least 2 steps after the previous add. A trend
that keeps working therefore reaches near-full exposure within a few steps,
while a signal that stalls stays a single 45% position with a hard stop
under it. Buys are checked against the bot's mirrored BTC balance (net of
pending buys) so orders are not rejected for insufficient BTC.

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
- **Circuit breaker**: portfolio drawdown beyond 2% flattens everything and
  keeps the bot out for 12 steps. When the breaker expires, the drawdown
  peak resets to the current equity, so the bot can trade again afterwards
  instead of being locked out by a stale peak for the rest of the window.

After an exit the asset cools down for 3 steps, or 16 steps if the exit was
below the entry close (losing signals cluster in chop; winning exits do
not). Positions still open at the end are sold by the ledger at the latest
close, the same price a manual exit would get, so the trailing stop stays
armed until the final step instead of flattening early.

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
most parameters one notch in either direction leaves every scenario result
unchanged or nearly so. The strategy was tuned against a scenario suite,
not just the practice window:

- **Practice window** (2026-12-01 → 12-04): score 1.0463, final 1.0627
  BTC, worst drawdown 1.55%, 8 trades. The window was two choppy days and
  one smooth +10% melt-up day; the bot sat out the chop entirely and
  captured the melt-up.
- **Mirrored window** (returns sign-flipped, a downtrend): score 0.9981,
  drawdown 0.10% — the selectivity stack keeps the bot almost flat.
- **Time-reversed window**: score 0.9944.
- **Sub-windows** (each half and quarter run standalone): scores between
  0.9963 and 1.0463; none catastrophically below 1.
- **Block-bootstrapped variants** (40 resampled windows, including
  negative-drift ones): median score 0.9941, 10th percentile 0.9700, worst
  drawdown across all 40 at most 3.02%.

The final window (2026-12-11 → 12-14) is future data and may look very
different from the practice window — in particular it may have no melt-up
day at all. The design bets on selectivity and drawdown control rather
than on any specific regime: in a flat or falling final window the expected
outcome is a score near 1 with a shallow drawdown, and in a trending one
the pyramiding captures most of the move. See README.md for practice-window
numbers.
