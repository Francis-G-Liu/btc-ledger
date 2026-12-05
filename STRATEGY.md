# Strategy

## Goal

The score is final BTC × (1 − worst drawdown). That multiplier makes capital
preservation worth more than aggression: ending at 1.05 BTC after a 10%
drawdown (0.945) loses to 1.02 BTC with a 1% drawdown (1.0098). The bot is
long-only (the ledger has no shorts) and profits only when an asset
outperforms BTC, so it stays in BTC unless a multi-hour relative uptrend is
clearly confirmed, and it leaves quickly when that trend breaks.

## Entry (all conditions must hold)

- **Trend**: EMA(8) above EMA(32) by at least 0.05%, price above EMA(32).
- **Momentum**: +1.2% or more over the last 32 candles (8 hours) versus BTC —
  comfortably above the 0.6% round-trip fee.
- **Regime**: 96-candle (24h) momentum above −1% for the asset and on
  cross-asset average, so bear-market rallies are mostly skipped.
- **Breakout proximity**: price within 0.2% of its 64-candle (16h) high.
- **Cross-asset confirmation**: at least two of ETH/SOL/RAY in an EMA uptrend
  (relative moves versus BTC are largely a common factor).
- **Risk gates**: portfolio drawdown below the 2.5% circuit breaker, per-asset
  cooldown elapsed, total exposure below 85%, at least 40 candles of history,
  and not in the last 12 steps of the window.

## Sizing

Base size 40% of total holdings, scaled down when 15-minute volatility
(32-candle) exceeds 0.4%, clamped to [20%, 50%]. One add-on of 25% is allowed
per position when momentum exceeds +2% and price is 1% above the entry close.
Buys are checked against the bot's mirrored BTC balance (net of pending buys)
so orders are not rejected for insufficient BTC.

## Exit (any condition triggers a full sale)

- **Trailing stop**: close falls 2.5–5% below the peak close since entry
  (5× current volatility, clamped).
- **Trend break**: EMA(8) falls 0.1% below EMA(32).
- **Momentum roll-over**: 24-candle momentum below −1.2%.
- **Time stop**: held 96 steps (24h) without gaining 0.2% over the entry close.
- **Circuit breaker**: portfolio drawdown beyond 2.5% flattens everything and
  keeps the bot out for 24 steps.

After an exit the asset cools down for 6 steps. Positions still open at the
end are sold by the ledger at the latest close, the same price a manual exit
would get, so the trailing stop stays armed until the final step instead of
flattening early.

## Prize-eligibility fallback

An entry with no filled trade ranks below every trader. If no trade has
filled by step 240, the bot probes the relatively strongest asset with a
minimum 20% buy under loosened conditions (EMA uptrend, momentum above
−0.2%), and unconditionally at step 270. Probe positions carry a tight 1.2%
trailing stop, bounding the cost of eligibility to a fraction of a percent.

## Accounting mirror and determinism

The bot reproduces the ledger's exact integer accounting internally: orders
fill at the next candle's open (rejected if the asset has no candle then),
buys spend a floored percent of total holdings with the 0.3% fee taken from
the spend, sells of 100% close the whole position. Its equity and drawdown
estimates therefore track the official curve closely enough for the circuit
breaker. There is no randomness, no clock dependence, and no network use:
identical input produces identical decisions.

## Validation

Parameters were chosen on a broad plateau, not a sharp optimum: EMA 8/32,
momentum 24–32 candles at 1.2–2%, trailing stops 2–4%, and sizes 30–45% all
score within a few tenths of a percent of each other on the practice window.
The strategy was also run on sign-flipped (downtrend-mirror) and
block-bootstrapped variants of the practice data, plus drift-shifted
scenarios; the chosen parameters keep the downtrend loss near 5% while
retaining most of the uptrend gain, and the fallback probe keeps every
scenario prize-eligible. See README.md for practice-window numbers.
