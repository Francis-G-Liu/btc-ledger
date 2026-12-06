# Strategy — BTC Ledger v10

## Objective

Maximize `final BTC × (1 − worst drawdown)` over 288 fifteen-minute steps
trading ETH, SOL and RAY quoted in BTC. Every trade costs 0.3%, fills at the
next candle's open, and is sized as a whole percent (20–100%) of total
holdings. The bot is long-only and deterministic: it mirrors the ledger's
exact integer accounting internally (pending buys reserve cash, sells are
capped at the position, fees floored), so both graded runs decide
identically.

## Indicators

Per asset, from closes only: returns over 2/4/8/12/24/48 bars, 24-bar
log-return volatility `sig`, a vol-adjusted momentum `score`, a leadership
score `lk`, 32-bar efficiency ratio, depth below the 32/48-bar means, and
fast/slow EMAs (6/24). A cross-asset snapshot from the previous step's
closes gives common-factor momentum (average returns), breadth (assets with
positive 4-bar return) and the vol-adjusted leader.

## Entries

**Deep dips.** An asset at least 1.0% below its 48-bar mean (or 0.9% / 2.6σ
below its 32-bar mean) is *armed*; the arm stays alive while it remains
0.8%+ below its mean. Entry requires armed depth ≥1.3%, the fall paused
(2-bar return positive, 4-bar return above −0.4%, an uptick), price still
at or below its slow EMA, breadth ≤1, and a non-freefall regime
(average 48/12/24-bar returns above −2.0%/−1.8%/−1.0%, own 24-bar return
above −2.6%). Size is tiered by depth (52/82/100%) and scaled by
√(0.0035/sig), floored at 0.62 — deep, calm dips get full size.

**Trend thrust.** When the common factor thrusts (average 4-bar return
≥0.6%, average 12-bar ≥0.15%, breadth ≥2) and the regime confirms
(average 24-bar ≥0.8%), the leader with efficiency ≥0.25 and strong
vol-adjusted momentum is bought at inverse-vol size (~78% base). With cash
available, any asset with its own strong thrust may enter as a basket leg.

**Grind and trend birth.** A leader with 24-bar return ≥1.6%, efficiency
≥0.32 and fast EMA above slow enters at ~64% base. An earlier "birth"
entry (fast above slow, price above fast EMA, fresh efficient momentum)
enters at ~58%.

**Rotation and re-entry.** When leadership rotates away from a held asset
to an absolutely strong leader, the bot sells and re-enters the new leader
within three steps. After a winning exit, persistent thrust re-enters.

**Cash discipline.** While any position is held, new legs are capped by
total exposure (basket cap ~68%); a trim-funded second leg may use freed
cash up to 85% exposure. A qualified second leg that is cash-bound asks
the concentrated holder (≥60% exposure, ≥6% gain) to trim 25%, then buys
when the cash lands. Losing-exit streaks scale all sizes down (×0.45 after
two losses in 64 steps, ×0.30 after three).

## Position management

**Dip positions** stop out at −clamp(2.6 × entry σ, 1.1%, 1.7%) — locked
to entry volatility so a stabilizing tape cannot tighten the stop into the
trough. They take profit at +2.4%, or at +1.5% into a weak regime unless
momentum is still strong, exit if stale after 48 bars, and convert into
trend positions when the bounce becomes a trend birth (24-bar return
≥1.2%, above slow EMA, common factor rising). A losing dip-origin exit
cools down new dip entries for 28 steps (48 after two in a row).

**Trend positions** use a graduated profit-protect trailing stop once peak
gain reaches 1.8%: tight (1.0–3.2%) for young chop spikes, wide
(2.8–5.0%, 5σ) for mature trends; a breach trims half, a deeper breach or
breach with collapsing momentum exits fully. A breakeven lock exits if a
1.5%+ peak gain round-trips to +0.2% with weak momentum. Converted dips
get one rollover trim when momentum rolls over. Fast-fail, shock trims
(−2% two-bar drop trims half, −3% exits), trend-break and time stops
bound losses; a −2.6% hard stop and a portfolio drawdown breaker
(trim at 3.5% drawdown, exit at 5% into a falling tape) bound tail risk.

**Trims and adds.** Extension trims bank half of a stretched winner
(gain >4.5%, >1.3% above fast EMA); parabolic exhaustion (gain >8.5%,
stretch >2%) exits fully so cash rotates into fresher legs. Trims are
bought back only on a real dip (≥3 steps later, price ≤99.5% of the trim
price, momentum intact). Winner adds pyramid into confirmed strength;
pullback adds buy 1.8% dips from the peak inside intact trends.

**Endgame.** From step 268, a vertical late move (gain >1.9%, 4-bar return
>1.3%) is trimmed 90% once and bought back on the dip. No fresh entries
from step 270; a bot with no fills yet makes one 20% trade so it ranks.

## Validation

Parameters were tuned on the practice window with coordinate search and
random-restart annealing under three robustness constraints: mirrored-data
score ≥0.98 (the bot must mostly sit out an inverted tape), practice
drawdown ≤2.2%, and one-at-a-time parameter perturbations keeping the
practice score ≥1.08. Knife-edge thresholds found by the perturbation test
were structurally de-risked (two-path dip conversion, entry-depth-floored
dip stop, floored/capped step thresholds, parabolic exit by stretch *or*
vertical thrust) so no single ±15% parameter move can collapse the score.

Final practice metrics (kit `grade-local`, process driver): score
**1.1575**, final **1.1773 BTC**, worst drawdown **1.69%**, 19 trades,
0 rejected. Mirrored-data score **0.9959** (final 1.0050 BTC, drawdown
0.90%). One-at-a-time ±15% parameter perturbation worst case **1.1332**.

Ablations (practice score change when the mechanism is disabled): dip
sleeve −0.177, dip→trend conversion −0.209, rollover trim −0.042,
extension/parabolic exit −0.041, basket legs −0.038, adds −0.022, endgame
spike trim −0.016, diversify trim −0.008. The volatility-locked dip stop
and the dip-loss cooldown are what keep the mirrored tape near breakeven;
confirm/pyramid adds on dips were removed after they proved toxic on
mirrored data. The profit-protect trail costs 0.004 on the practice path
but is kept as insurance against a reversing final window.
