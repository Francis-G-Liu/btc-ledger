# Strategy — BTC Ledger v9

## The problem in one paragraph

The bot starts with 1 BTC, trades ETH, SOL and RAY quoted in BTC over 288
15-minute steps, pays 0.3% per trade, and every trade is at least 20% of
total holdings. The score is final BTC × (1 − worst drawdown), so a trade
only pays if its expected gain clears the fee, the 20% granularity, and the
drawdown it can add. The bot is long-only (the ledger has no shorts) and
concentration-first: it usually holds one large position rather than
spreading thin, because diluted entries pay the same fees for a fraction of
the move. It mirrors the ledger's exact integer accounting internally —
next-open fills, the 0.3% fee (9970/10000), percent-of-holdings sizing with
pending buys reserving cash — so its equity estimate tracks the official one
and its decisions are identical across runs. Cash that would be stranded
below the 20% minimum trade (leftover between 5% and 20% of holdings) is
deployed into the current buy, keeping a 3% reserve, instead of sitting idle.

## Signals

All signals are computed from closes. Per asset, each step:

- **Returns**: r2, r4, r8, r12, r24, r48 (30-minute to 12-hour).
- **Volatility σ**: standard deviation of the last up-to-24 log returns,
  floored at 0.12% (0.30% before enough data).
- **Momentum score**: `0.5 · r4/(2σ) + 0.5 · r12/(σ√12)` — 1-hour and 3-hour
  momentum on a volatility-normalized scale.
- **Leader key lk**: `(0.45·r4 + 0.35·r12 + 0.20·r24) / √(σ/0.003)`; the
  snapshot leader is the asset with the highest lk.
- **Efficiency ratio ER32**: |net move| / path length over 32 candles.
- **Dip depth**: 32/48-candle mean over the current close, minus 1.
- **EMAs**: fast EMA with α = 2/7, slow EMA with α = 2/25.

Cross-asset decisions use a **snapshot** taken at the start of the step from
closes through the previous step, so every asset in a step is judged on the
same information: leader, average r4/r8/r12/r24/r48, and breadth (how many
assets have r4 > 0). The snapshot exists once every asset has ≥ 25 closes
and is "full" once every asset has ≥ 49.

Entry sizes pass through two scalings: **volSize** scales a base percent by
√(0.35%/σ), clamped to 45–92%, and **riskScale** multiplies sizes by 0.45
after two losing exits in the last 64 steps and 0.30 after three.

## Entries

### Dip sleeve (range mean reversion that can become a trend)

- **Arming**: depth48 ≥ 1.2%, or depth32 ≥ max(1.1%, 3σ), arms a dip for
  5 steps; the armed (peak) depth is remembered across the arming window.
- **Entry**: while armed, the fall must pause (r2 > 0 and close above the
  previous close), breadth ≤ 1, score > −1.5, σ ≤ 0.7%, average r48 > −2%,
  average r12 > −1.8%, average r24 > −1%, own r24 > −3.2% (no dip-buying
  in freefall). Before the snapshot is full, entry additionally requires a
  market-wide dip: armed depth ≥ 1.4% and average r12 ≤ −0.5%. A portfolio
  drawdown beyond 3% blocks shallow dips (armed depth < 1.5%).
- **Size** by armed depth and regime, times riskScale: depth ≥ 3% → 40%
  (extreme depth is sized down — it is as often a falling knife as a
  bargain); depth ≥ 2.2% with average r48 > −0.6% → 95%; depth ≥ 1.4% with
  σ ≤ 0.35% → 95%; depth ≥ 1.4% → 75%; otherwise 52%.
- **Dip second position**: while a dip position is held, another asset's
  deep dip (armed depth ≥ 1.8%, total exposure < 70%) may be bought at 35%
  under the same pause/regime gates.
- **Dip exits**: a volatility-scaled stop, −min(1.8%, max(1.2%, 3σ));
  profit at +2.4%, or at +1.5% when the market average r24 is negative;
  a stale exit (age ≥ 40, gain < +0.5%, r24 < +0.5%, depth48 < 0.8%); a
  regime-break exit (average r48 < −3%). One averaging-down add of 25% is
  allowed within 48 steps when price falls materially below entry while
  still deep versus the 48-candle mean and the fall has paused. A full dip
  exit cools dip entries for 16 steps.
- **Conversion**: a dip whose bounce becomes a trend birth — r24 ≥ +1.2%,
  close above the slow EMA, r8 > 0, market average r12 > 0 — converts to a
  trend position and is then managed by the trend exits below. This
  conversion is the strategy's main engine: range dips that turn into
  melt-ups are held, not sold at the dip target.

### Trend entries

Flat entries are blocked during an exit cooldown (12 steps after an exit
that gained > +8%, 6 after a losing exit, otherwise 3) and, beyond 3%
portfolio drawdown, require score ≥ 1.5.

- **Thrust basket**: common-factor thrust — average r4 ≥ +0.7%, average
  r12 ≥ +0.2%, breadth ≥ 2 — plus average r24 ≥ +1.5%, own score ≥ 0.8 and
  r8 ≥ +1.2% enters **any** asset at 46% × riskScale, not only the leader.
  With cash available (typically after a parabolic exit) this rotates into
  fresh legs in the same step the thrust prints.
- **Leader thrust**: the leader under thrust with r8 ≥ +1.0% and
  score ≥ 0.9 enters at volSize(70).
- **Grind**: a steady leader trend (r24 ≥ +1.8%, average r24 ≥ +0.8%,
  ER32 ≥ 0.35, fast EMA above slow EMA) enters at volSize(60) without a
  thrust bar.
- **Rotation entry**: within 3 steps of a leadership-rotation exit, the new
  leader enters at volSize(75) with score ≥ 0.7.
- **Winning re-entry**: within 20 steps of a winning exit, close above the
  slow EMA with thrust and r24 ≥ +1.0% re-enters at volSize(70).
- **Second legs while holding**: a flat asset may join at 38% × riskScale
  under thrust-basket conditions while total exposure plus pending buys
  stays below 65% (with a 12/6/3-step basket cooldown by last-exit gain,
  and only before step 262); after any position has trimmed, a strong
  second leg (score ≥ 1.2, r8 ≥ +2.5%, exposure < 60%) may enter at 35%.

## Exits and adds (trend positions)

Always-on exits run first: a portfolio drawdown breaker (drawdown > 4.5%
resets the peak; it sells fully and cools entries for 24 steps when the
market average r12 is negative, otherwise halves), a hard stop at −3%, and
shock exits (r2 ≤ −3% exits fully; r2 ≤ −2% below the fast EMA trims half,
once).

Before the endgame (step < 262), trend exits are deliberately few and wide:

- **Converted-dip rollover trim**: a converted dip aged ≥ 20 steps with
  gain > +0.5% whose momentum stalls (r12 < +1.6%, r8 < +2%, score < 1.4)
  sells half, once per peak (a new peak re-arms it). Aged converted dips
  that stop trending are harvested in halves instead of round-tripping.
- **Fast-fail**: a non-dip position aged ≥ 4 steps, down ≥ 0.8%, with
  score < 0.5 in a weak market (average r24 < +1%) exits fully.
- **Breakeven lock**: peak gain ≥ +1.5% given back to ≤ +0.2% with
  score < 0.8 exits fully.
- **Young trail**: positions younger than 48 steps with peak gain ≥ +2% in
  a non-thrusting market (average r24 < +2%) get a graduated trail of
  min(3%, max(1.8%, 3.5σ)): half at the trail, fully on a deeper break or a
  negative r12; a stalled spike (gain ≥ +1.8%, r8 < 0, score < 1.2) is
  harvested fully.
- **Wide trail**: close below peak × (1 − min(5.5%, max(3%, 5σ))) with
  r12 < +0.5% exits fully.
- **Trend break**: close below slow EMA × 0.99 with r24 < −1.5%.
- **Rotation exit**: after ≥ 8 steps, if another asset leads in absolute
  terms (leader lk ≥ own lk + 0.005, leader r8 ≥ +1.2%, leader r24 ≥ +1.5%,
  own r8 < +0.5%, leader exposure < 55%, and the leader is not in a
  parabolic-exit cooldown with a faded score), the fading holding exits
  fully and the rotation entry above may buy the leader.
- **Time stop**: age ≥ 96 steps with gain < +1%.

Extension management runs in and out of the endgame: stretch is close over
the fast EMA minus 1. A winner with gain > +4.5% stretched more than 1.3%
(1.8% in the endgame) above its fast EMA sells half, once per stretch
episode; extreme parabolic exhaustion (gain > +8.5%, stretch > 2%) exits
fully, freeing cash for the thrust basket. In the endgame, from step 270, a
winner up > +2% with a 4-candle spike > +1.7% sells half into strength.

Adds (before step 280, position exposure < 90%):

- **Trim buybacks**: a trimmed leader buys back 30% on a pullback (stretch
  ≤ 0.5%, close < peak × 0.985, score ≥ 1.0, r4 ≥ 0, r24 > +0.5%) or 35%
  on fresh thrust before the endgame (score ≥ 1.5, r8 ≥ +2%). Trimmed
  positions are not confirmation-added, so a trim is only undone by a
  pullback or renewed leadership thrust.
- **Confirmation add**: an untrimmed winner (age ≥ 2, gain > 0, exposure
  < 60%, score ≥ 0.9, average r4 ≥ +0.2%, and average r24 ≥ +2% or
  gain > +1.5%) adds 25%, unless it is chasing an extended move
  (gain > +2% with r24 < +2%).
- **Pullback add**: a position still deep versus its 48-candle mean
  (depth48 ≥ 0.6%) that pulls back below peak × 0.985 with r2 > 0 and
  average r48 > −2% adds 40% (exposure < 60%) or 25%.
- **Armed pullback add**: a winner (gain > +1%) pulling back 1.8% from its
  peak while above the slow EMA with r24 ≥ +1% adds 25%, once per peak.

## Risk shell and endgame

- Entries stop at step 274. From step 262 the pre-endgame trend exits switch
  off: positions are held to the close-sale, with only the always-on
  breaker/stops, extension trims, the late spike trim, and adds (to step
  280) still active — late in the window there is no time to recover a
  churned exit's fee, and a drawdown taken after step 262 cannot be
  repaired by re-entry.
- **Fallback**: if nothing has filled by step 248, the leader with fast EMA
  above slow EMA gets a 20% probe; from step 274 a still-unfilled bot buys
  20% unconditionally (to step 285), guaranteeing the at-least-one-trade
  prize bar.

## Validation

Local simulator mirroring the kit's ledger; grade-local confirms the same
practice numbers (simulator practice score and final BTC match grade-local
exactly; drawdown differs by < 0.000001 from the kit's floored ppm):

- Practice window (grade-local, process driver): score
  1,139,503,963,471 pBTC (1.1395), final 1,162,126,719,191 pBTC (+16.21%),
  worst drawdown 1.95%, 15 trades (ETH 3, SOL 2, RAY 10), 0 rejected. Two
  executions reproduced byte for byte.
- Sign-flipped mirror (every return negated): score 0.9807, final 0.9971,
  worst drawdown 1.64%, 10 trades. In a downtrend the bot takes only
  shallow, stopped dip bounces and otherwise stands aside; riskScale keeps
  sizes small after losing exits.
- Parameter perturbation: 32 one-at-a-time moves of headline parameters
  (thrust/confirmation/basket score bars, dip take-profit, parabolic and
  extension gains, rollover score and age, dip-stop and trail σ multiples,
  pullback depth, basket fraction 46% → 38%/54%, conversion r24 threshold
  1.2% → 1.0%/1.4%, hard stop, spike threshold, dip size tiers scaled down
  and up). Most moves leave the practice path unchanged — those thresholds
  are not binding on this window. The binding sensitivities are the
  conversion threshold (1.4% → practice 1.0883, mirror still 0.9807), dip
  sizes scaled down (1.1281), the late spike threshold (1.1362), the
  rollover score bar (1.1383) and the basket fraction (1.1384). A combined
  adverse set (conversion 1.4% + basket 38% + dip sizes down + wider young
  trail) scores practice 1.0861, mirror 0.9815, drawdown 1.55%.

The known weakness is the conversion threshold: much of the return comes
from dips that convert and ride a melt-up, so a final window whose bounces
thrust less cleanly will convert fewer dips and score closer to the
perturbed 1.09 line than to 1.14. The mirror and perturbation checks bound
that downside rather than eliminate it: the bot is long-only, so a falling
final window is survived (drawdown control, small sizes after losses), not
profited from.
