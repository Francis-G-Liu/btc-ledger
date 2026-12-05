// BTC Ledger bot v3: relative-strength trend capture with market-thrust waivers on BTC-quoted 15-minute candles.
//
// Protocol (agent-fun/btc-ledger/v1): read one JSON candle line per asset per 15-minute step on stdin, answer
// exactly one JSON decision line per input line on stdout, exit when stdin closes. Prices are integer pBTC
// (10^-12 BTC) per whole unit, sent as decimal strings.
//
// Strategy (see STRATEGY.md): long-only trend following against BTC. The score is final BTC times
// (1 - worst drawdown) and every trade costs at least 20% of holdings plus a 0.3% fee, so the bot is built
// around selectivity first and capture second. The v3 changes over v2, each validated against a scenario
// suite (practice, mirrored, sub-windows, bootstraps, synthetic regimes):
//
// - Market-thrust waivers: when the cross-asset average 3-hour momentum is at least +1.5% (a common-factor
//   thrust), the two slowest entry conditions relax — the 6-hour efficiency ratio may be substituted by a
//   strong 3-hour efficiency ratio, and the 32-candle breakout may be substituted by strong own momentum.
//   Trend births are detected about 4 steps earlier, while single-asset spikes (average momentum low) stay
//   blocked by the full v2 stack.
// - Relative-strength concentration: assets are ranked by 3-hour momentum on the previous step's
//   cross-section. Near-leader assets enter at full size; weaker qualifiers enter only as 20% satellites,
//   one satellite slot at a time, and only once the leader position is profitable (or exposure is still
//   low). A much stronger satellite candidate switches the slot (sells the held satellite, buys the
//   candidate). After a winning leader exit, a 6-step rotation window lets the top-2 assets enter at full
//   size so capital rotates into the next leg without delay.
// - Reclaim re-entry: after an exit, two consecutive closes back above the exit peak with market thrust
//   re-enter at 40% (leader-priority gated), so a stop-out shakeout in a continuing trend is repaired
//   instead of missing the recovery leg.
// - Two-tier drawdown breaker: drawdown beyond 2.2% blocks new entries and adds (peak resets after 12
//   steps); beyond 2.8% flattens everything. The v2 single 2% flattening breaker whipsawed positions at
//   dip bottoms; the tiered version protects capital without forcing exits into noise.
// - End-of-window hold: from step 264 the trailing/trend exits disarm (the ledger sells open positions at
//   the latest close anyway); only a 3% hard stop under the entry, a 2.5% drop from the peak close, or the
//   hard breaker can exit. Late noise dips no longer forfeit the final leg, while a genuine late crash is
//   still bounded.
// - Volatility-scaled sizing strengthened (reference volatility 0.3%, exponent 0.7) and the losing-exit
//   cooldown lengthened to 24 steps, cutting churn in high-volatility chop.
//
// Entries still require the full selectivity stack (EMA spread, efficiency ratios, momentum, breakout,
// 24-hour regime, all-three-assets breadth, 3-step persistence) outside thrust conditions; exits combine a
// volatility-scaled trailing stop that tightens as the gain grows, a hard stop under the entry, an EMA
// trend break, a momentum roll-over, an efficiency-ratio collapse, a stale-position time stop, and rotation
// out of a fading holding. Pyramid adds follow a gain ladder, one step apart during market thrust. A
// late-window fallback probe guarantees at least one filled trade (the prize-eligibility bar).
//
// The bot mirrors the ledger's exact integer accounting (fills at the next candle's open, 0.3% fee,
// percent-of-holdings sizing) so its internal equity estimate tracks the official one. Everything is
// deterministic: no randomness, no clock, no network, no imports. Money math is BigInt; indicators use
// ordinary double arithmetic on the same inputs every run, so two runs decide identically.

const P = 10n ** 12n; // pBTC per BTC; also quantity units per whole asset unit
const STEP_MS = 15 * 60_000;
const TOTAL_STEPS = 288; // window length fixed by the rules

// --- strategy parameters (chosen on a broad plateau, see STRATEGY.md) ---
const EMA_FAST = 3;
const EMA_SLOW = 12;
const WARMUP = 28; // candles of history before any entry
const MOM_N = 12; // 3-hour momentum lookback (candles)
const MOM_MIN = 0.004; // entry needs +0.4% over MOM_N
const MOM_SHORT_N = 6; // 1.5-hour confirmation lookback
const MOM_SHORT_MIN = 0.0005; // ... and +0.05% over MOM_SHORT_N
const SPREAD_MIN = 0.004; // fast EMA must clear slow EMA by 0.4%
const EXIT_EMA_EPS = 0.001; // exit when fast EMA falls 0.1% below slow EMA
const ER_N = 24; // efficiency-ratio lookback (6 hours)
const ER_MIN = 0.25; // entry needs this asset's efficiency ratio at least 0.25
const ER_AVG_MIN = 0.22; // ... and the cross-asset average at least 0.22
const ER_EXIT_MIN = 0.2; // exit when the efficiency ratio collapses below 0.2 ...
const ER_EXIT_MIN_HOLD = 16; // ... after holding at least this many steps
const LONG_N = 96; // 24-hour regime lookback
const LONG_MIN = 0; // asset's LONG_N momentum must not be negative
const LONG_AVG_MIN = -0.005; // cross-asset average LONG_N momentum above -0.5%
const BREAK_N = 32; // entry needs a breakout over the prior 32 closes ...
const BREAK_MARGIN = 0.0005; // ... by at least 0.05%
const MIN_UP_ASSETS = 3; // all three assets in an EMA uptrend
const PERSIST_K = 3; // full entry signal must hold this many consecutive steps
const WAIVER_AVG_M12 = 0.015; // market thrust: cross-asset average MOM_N momentum at least +1.5%
const WAIVER_ER12_MIN = 0.35; // thrust substitute: 3-hour efficiency ratio at least 0.35 ...
const WAIVER_ER24_FLOOR = 0.15; // ... with the 6-hour efficiency ratio at least 0.15
const WAIVER_ER12_AVG = 0.3; // thrust substitute for the average: mean 3-hour efficiency ratio at least 0.30
const WAIVER_M12 = 0.02; // thrust substitute for the breakout: own MOM_N momentum at least +2%
const CONC_MARGIN = 0.01; // near-leader: own MOM_N momentum within 1% of the leader's
const SAT_SIZE = 20; // satellite entry size, percent of total holdings
const SAT_SLOT = 0.15; // satellite slot: total satellite exposure below 15% counts as free
const SAT_LEADER_GAIN = 0.015; // satellite allowed once the leader position is up at least 1.5%
const SAT_SWITCH_GAP = 0.01; // satellite switch: candidate beats held satellite by 1% over MOM_N
const ROT_WINDOW = 6; // steps after a winning leader exit where the top-2 assets count as near-leader
const ROT_TOP2_MARGIN = 0.002; // rotation-window near-leader margin under the second-ranked momentum
const RECLAIM_WINDOW = 10; // steps after an exit where a reclaim re-entry is allowed
const RECLAIM_CONFIRM = 2; // consecutive closes above the exit peak a reclaim needs
const RECLAIM_SIZE = 40; // reclaim entry size, percent of total holdings
const RECLAIM_MARGIN = 0.002; // reclaim needs own MOM_N momentum within 0.2% of the leader's (or be leader)
const SIZE_BASE = 45; // entry size, percent of total holdings
const SIZE_MAX = 55;
const BREADTH_BOOST = 1.15; // size multiplier when all three assets trend up
const MAX_EXPOSURE = 0.95; // cap on total position value / equity
const VOL_N = 32; // volatility lookback (candles)
const VOL_REF = 0.003; // reference 15-minute volatility for sizing
const VOL_POW = 0.7; // size scales with (VOL_REF / vol) ** VOL_POW, down only
const STOP_MIN = 0.02; // trailing-stop floor (2% below peak close)
const STOP_MAX = 0.035; // trailing-stop cap
const STOP_VOL_MULT = 4.5; // stop = clamp(STOP_VOL_MULT * vol, STOP_MIN, STOP_MAX)
const LOCK_TIGHTEN = 0.25; // trailing stop tightens by this fraction of the peak gain ...
const LOCK_FLOOR = 0.008; // ... down to a 0.8% floor
const HARD_STOP = 0.02; // exit 2% below the entry close regardless of the peak
const MOM_EXIT_N = 20; // momentum roll-over exit lookback
const MOM_EXIT_MIN = -0.01; // exit when MOM_EXIT_N momentum below -1%
const TIME_STOP = 96; // exit a position held this long without progress
const TIME_STOP_MIN_GAIN = 0.002;
const ROT_N = 20; // rotation lookback
const ROT_GAP = 0.014; // leave a fading holding when another asset beats it by 1.4% over ROT_N
const COOLDOWN = 3; // steps to wait after a non-losing exit before re-entering
const LOSS_COOLDOWN = 24; // steps to wait after a losing exit
const BREAKER_SOFT = 0.022; // soft breaker: drawdown beyond 2.2% blocks entries/adds for BREAKER_COOL steps
const BREAKER_HARD = 0.028; // hard breaker: drawdown beyond 2.8% flattens everything
const BREAKER_COOL = 12; // steps a tripped breaker stays on (then the drawdown peak resets)
const END_HOLD_STEP = 264; // from this step, trailing/trend exits disarm (see END_PEAK_STOP)
const END_PEAK_STOP = 0.025; // end-of-window exit: close 2.5% below the peak close
const HARD_STOP_END = 0.03; // end-of-window hard stop: 3% below the entry close
const NO_ENTRY_TAIL = 6; // no fresh entries in the last 6 steps
const MAX_ADDS = 3; // pyramid adds per position
const ADD_MIN_AGE = 2; // steps between adds (1 during market thrust)
const ADD_MIN_GAIN = 0.002; // first add rung: price 0.2% above the entry close ...
const ADD_RUNG_STEP = 0.002; // ... each later rung 0.2% higher
const ADD_SIZE = 30; // add size, percent of total holdings
const FALLBACK_STEP = 240; // loosened probe entry allowed from this step
const FALLBACK_MOM_MIN = -0.002;
const HARD_FALLBACK_STEP = 270; // unconditional minimum probe if still no trade
const PROBE_SIZE = 20;
const PROBE_STOP = 0.012; // tight trailing stop for probe positions

type Decision = { action: 'hold' } | { action: 'buy' | 'sell'; pct: number };
const HOLD: Decision = { action: 'hold' };

const value = (qty: bigint, price: bigint): bigint => (qty * price) / P;
const afterFee = (x: bigint): bigint => (x * 9970n) / 10000n;

interface Candle {
  asset: string;
  t: number;
  o: bigint;
  c: bigint;
}

interface AssetState {
  closes: number[];
  emaF: number | null;
  emaS: number | null;
  qty: bigint;
  latest: bigint;
  pending: { side: 'buy' | 'sell'; amount: bigint; t: number } | null;
  entryStep: number;
  entryClose: number;
  peakClose: number;
  adds: number;
  lastAddStep: number;
  streak: number;
  cooldownUntil: number;
  probe: boolean;
  sat: boolean;
}

function newAsset(): AssetState {
  return {
    closes: [],
    emaF: null,
    emaS: null,
    qty: 0n,
    latest: 0n,
    pending: null,
    entryStep: -1,
    entryClose: 0,
    peakClose: 0,
    adds: 0,
    lastAddStep: -99,
    streak: 0,
    cooldownUntil: -1,
    probe: false,
    sat: false,
  };
}

class Bot {
  assets = new Map<string, AssetState>();
  btc: bigint = P;
  step = -1;
  curT: number | null = null;
  eqPeak = Number(P);
  breakerUntil = -1;
  filledTrades = 0;
  prevM12 = new Map<string, number>();
  switchOut: string | null = null;
  switchIn = new Map<string, number>();
  exitPeak = new Map<string, number>();
  exitStep = new Map<string, number>();
  reclaimCount = new Map<string, number>();
  rotUntil = -1;

  state(asset: string): AssetState {
    let st = this.assets.get(asset);
    if (st === undefined) this.assets.set(asset, (st = newAsset()));
    return st;
  }

  equity(): bigint {
    let e = this.btc;
    for (const st of this.assets.values()) if (st.qty > 0n) e += value(st.qty, st.latest);
    return e;
  }

  exposure(): number {
    const e = this.equity();
    if (e <= 0n) return 0;
    let held = 0n;
    for (const st of this.assets.values()) if (st.qty > 0n) held += value(st.qty, st.latest);
    return Number(held) / Number(e);
  }

  satExposure(): number {
    const e = this.equity();
    if (e <= 0n) return 0;
    let held = 0n;
    for (const st of this.assets.values()) if (st.qty > 0n && st.sat) held += value(st.qty, st.latest);
    return Number(held) / Number(e);
  }

  reservedBtc(): bigint {
    let r = 0n;
    for (const st of this.assets.values())
      if (st.pending !== null && st.pending.side === 'buy') r += st.pending.amount;
    return r;
  }

  /** Apply this asset's pending order if it fills at this candle's open. */
  applyPending(st: AssetState, candle: Candle): void {
    const pend = st.pending;
    st.pending = null;
    if (pend === null) return;
    if (candle.t !== pend.t + STEP_MS) return; // no candle at the next step: rejected
    if (pend.side === 'buy') {
      const qty = (afterFee(pend.amount) * P) / candle.o;
      if (qty <= 0n) return;
      this.btc -= pend.amount;
      if (st.qty === 0n) {
        st.entryStep = this.step;
        st.entryClose = Number(candle.c) / Number(P);
        st.peakClose = st.entryClose;
        st.adds = 0;
        st.lastAddStep = this.step;
      }
      st.qty += qty;
      this.filledTrades += 1;
    } else {
      this.btc += afterFee(value(pend.amount, candle.o));
      st.qty -= pend.amount;
      this.filledTrades += 1;
      if (st.qty <= 0n) {
        st.qty = 0n;
        st.probe = false;
        st.sat = false;
      }
    }
  }

  momentum(st: AssetState, n: number): number {
    const h = st.closes;
    if (h.length <= n) return 0;
    return h[h.length - 1] / h[h.length - 1 - n] - 1;
  }

  /** Kaufman efficiency ratio: |net move| / sum |step moves| over n steps (1 = perfectly smooth trend). */
  effRatio(st: AssetState, n: number): number {
    const h = st.closes;
    if (h.length <= n) return 0;
    let path = 0;
    for (let i = h.length - n; i < h.length; i++) path += Math.abs(h[i] - h[i - 1]);
    return path <= 0 ? 0 : Math.abs(h[h.length - 1] - h[h.length - 1 - n]) / path;
  }

  volatility(st: AssetState): number {
    const h = st.closes;
    const n = Math.min(h.length - 1, VOL_N);
    if (n < 4) return VOL_REF;
    let mean = 0;
    const rets: number[] = [];
    for (let i = h.length - n; i < h.length; i++) {
      const r = Math.log(h[i] / h[i - 1]);
      rets.push(r);
      mean += r;
    }
    mean /= rets.length;
    let varSum = 0;
    for (const r of rets) varSum += (r - mean) ** 2;
    return Math.sqrt(varSum / rets.length);
  }

  uptrendCount(): { up: number; tot: number } {
    let up = 0;
    let tot = 0;
    for (const st of this.assets.values()) {
      if (st.closes.length >= WARMUP && st.emaF !== null && st.emaS !== null) {
        tot += 1;
        if (st.emaF > st.emaS) up += 1;
      }
    }
    return { up, tot };
  }

  longMomentumOk(st: AssetState): boolean {
    if (st.closes.length <= LONG_N) return true;
    if (this.momentum(st, LONG_N) < LONG_MIN) return false;
    let sum = 0;
    let cnt = 0;
    for (const s of this.assets.values()) {
      if (s.closes.length > LONG_N) {
        sum += this.momentum(s, LONG_N);
        cnt += 1;
      }
    }
    return cnt === 0 || sum / cnt >= LONG_AVG_MIN;
  }

  avgM12(): number {
    let sum = 0;
    let cnt = 0;
    for (const s of this.assets.values()) {
      if (s.closes.length > MOM_N) {
        sum += this.momentum(s, MOM_N);
        cnt += 1;
      }
    }
    return cnt === 0 ? 0 : sum / cnt;
  }

  /** Leader by MOM_N momentum on the previous step's cross-section (all assets aligned). */
  leader(): { asset: string | null; m12: number } {
    let best: string | null = null;
    let bestM = -Infinity;
    if (this.prevM12.size > 0) {
      for (const [a, m] of this.prevM12) {
        if (m > bestM) {
          bestM = m;
          best = a;
        }
      }
      return { asset: best, m12: bestM };
    }
    for (const [a, s] of this.assets) {
      if (s.closes.length > MOM_N) {
        const m = this.momentum(s, MOM_N);
        if (m > bestM) {
          bestM = m;
          best = a;
        }
      }
    }
    return { asset: best, m12: best === null ? 0 : bestM };
  }

  leaderGain(): number {
    const { asset } = this.leader();
    if (asset === null) return 0;
    const st = this.assets.get(asset);
    if (st === undefined || st.qty === 0n || st.entryClose <= 0 || st.closes.length === 0) return 0;
    return st.closes[st.closes.length - 1] / st.entryClose - 1;
  }

  tryBuy(st: AssetState, t: number, size: number): Decision {
    size = Math.max(20, Math.min(100, Math.floor(size)));
    const e = this.equity();
    let spend = (e * BigInt(size)) / 100n;
    if (spend > this.btc - this.reservedBtc()) {
      size = 20;
      spend = (e * 20n) / 100n;
      if (spend > this.btc - this.reservedBtc()) return HOLD;
    }
    st.pending = { side: 'buy', amount: spend, t };
    return { action: 'buy', pct: size };
  }

  sellAll(st: AssetState, t: number, asset: string): Decision {
    this.exitPeak.set(asset, st.peakClose);
    this.exitStep.set(asset, this.step);
    const lastClose = st.closes[st.closes.length - 1];
    // A winning main-position exit opens a rotation window for the next leg.
    if (!st.sat && st.entryClose > 0 && lastClose > st.entryClose) this.rotUntil = this.step + ROT_WINDOW;
    st.pending = { side: 'sell', amount: st.qty, t };
    const losing = st.entryClose > 0 && lastClose < st.entryClose;
    st.cooldownUntil = this.step + (losing ? LOSS_COOLDOWN : COOLDOWN);
    return { action: 'sell', pct: 100 };
  }

  decide(candle: Candle): Decision {
    const st = this.state(candle.asset);
    if (candle.t !== this.curT) {
      // Snapshot the cross-section through the previous step before this step's candles land.
      this.prevM12.clear();
      for (const [a, s] of this.assets) if (s.closes.length > MOM_N) this.prevM12.set(a, this.momentum(s, MOM_N));
      this.curT = candle.t;
      this.step += 1;
    }
    this.applyPending(st, candle);
    st.latest = candle.c;
    const cf = Number(candle.c) / Number(P);
    st.closes.push(cf);
    const af = 2 / (EMA_FAST + 1);
    const asl = 2 / (EMA_SLOW + 1);
    if (st.emaF === null || st.emaS === null) {
      st.emaF = cf;
      st.emaS = cf;
    } else {
      st.emaF += af * (cf - st.emaF);
      st.emaS += asl * (cf - st.emaS);
    }
    const eq = Number(this.equity());
    if (eq > this.eqPeak) this.eqPeak = eq;
    // Breaker expiry resets the drawdown peak, so a tripped breaker cannot lock the bot out forever.
    if (this.breakerUntil >= 0 && this.step >= this.breakerUntil) {
      this.eqPeak = eq;
      this.breakerUntil = -1;
    }
    const dd = this.eqPeak > 0 ? (this.eqPeak - eq) / this.eqPeak : 0;
    return st.qty > 0n ? this.managePosition(st, candle.t, cf, dd, candle.asset) : this.considerEntry(st, candle.t, cf, dd, candle.asset);
  }

  managePosition(st: AssetState, t: number, cf: number, dd: number, asset: string): Decision {
    if (this.switchOut === asset) {
      this.switchOut = null;
      return this.sellAll(st, t, asset);
    }
    if (cf > st.peakClose) st.peakClose = cf;
    const age = this.step - st.entryStep;
    const endHold = !st.probe && this.step >= END_HOLD_STEP;
    let stop = st.probe
      ? PROBE_STOP
      : Math.min(STOP_MAX, Math.max(STOP_MIN, STOP_VOL_MULT * this.volatility(st)));
    // Tighten the trailing stop as the position's gain grows (protects the score multiplier).
    if (!st.probe) {
      const gain = st.peakClose / st.entryClose - 1;
      if (gain > 0) stop = Math.max(LOCK_FLOOR, stop - gain * LOCK_TIGHTEN);
    }
    const hardHit = !st.probe && cf < st.entryClose * (1 - (endHold ? HARD_STOP_END : HARD_STOP));
    const breakerHit = dd > BREAKER_HARD;
    if (breakerHit) this.breakerUntil = this.step + BREAKER_COOL;
    if (endHold) {
      // End of window: only catastrophic exits; the ledger close-sale prices the rest.
      if (hardHit || breakerHit || cf < st.peakClose * (1 - END_PEAK_STOP)) return this.sellAll(st, t, asset);
      return HOLD;
    }
    let exitNow = false;
    if (cf < st.peakClose * (1 - stop)) exitNow = true;
    if (hardHit) exitNow = true;
    if (st.emaF !== null && st.emaS !== null && st.emaF < st.emaS * (1 - EXIT_EMA_EPS)) exitNow = true;
    if (this.momentum(st, MOM_EXIT_N) < MOM_EXIT_MIN) exitNow = true;
    if (age >= ER_EXIT_MIN_HOLD && this.effRatio(st, ER_N) < ER_EXIT_MIN) exitNow = true;
    if (age >= TIME_STOP && cf < st.entryClose * (1 + TIME_STOP_MIN_GAIN)) exitNow = true;
    // Rotation: leave a fading holding when another asset is much stronger.
    if (!st.probe) {
      const mine = this.momentum(st, ROT_N);
      if (mine < 0) {
        for (const s of this.assets.values()) {
          if (s !== st && s.closes.length > ROT_N && this.momentum(s, ROT_N) > mine + ROT_GAP) {
            exitNow = true;
            break;
          }
        }
      }
    }
    if (breakerHit) exitNow = true;
    if (exitNow) return this.sellAll(st, t, asset);
    if (dd > BREAKER_SOFT) return HOLD; // soft breaker: no adds into a drawdown
    // Pyramid adds: ladder rungs at increasing gains above the entry close. Satellites add only once the
    // leader is gone or they have become near-leader themselves.
    let satBlock = false;
    if (st.sat) {
      const lead = this.leader();
      const leadSt = lead.asset === null ? undefined : this.assets.get(lead.asset);
      const leadHeld = lead.asset !== null && lead.asset !== asset && leadSt !== undefined && leadSt.qty > 0n;
      const near = this.momentum(st, MOM_N) >= lead.m12 - CONC_MARGIN;
      satBlock = leadHeld && !near;
    }
    const addAge = this.avgM12() >= WAIVER_AVG_M12 ? 1 : ADD_MIN_AGE;
    const rung = ADD_MIN_GAIN + st.adds * ADD_RUNG_STEP;
    if (
      !st.probe &&
      !satBlock &&
      st.adds < MAX_ADDS &&
      this.step - st.lastAddStep >= addAge &&
      this.step < TOTAL_STEPS - NO_ENTRY_TAIL &&
      this.momentum(st, MOM_N) > 0 &&
      cf > st.entryClose * (1 + rung) &&
      this.exposure() < MAX_EXPOSURE
    ) {
      const dec = this.tryBuy(st, t, ADD_SIZE);
      if (dec.action === 'buy') {
        st.adds += 1;
        st.lastAddStep = this.step;
      }
      return dec;
    }
    return HOLD;
  }

  /** The full entry signal, with market-thrust waivers for the two slowest conditions. */
  signalOk(st: AssetState, cf: number): boolean {
    const n = st.closes.length;
    if (st.emaF === null || st.emaS === null) return false;
    if (st.emaF <= st.emaS || cf <= st.emaS) return false;
    if (st.emaF / st.emaS - 1 < SPREAD_MIN) return false;
    const thrustMkt = this.avgM12() >= WAIVER_AVG_M12;
    const er24 = this.effRatio(st, ER_N);
    if (er24 < ER_MIN) {
      // Thrust substitute: a strong 3-hour efficiency ratio over a non-collapsed 6-hour one.
      if (!(thrustMkt && this.effRatio(st, MOM_N) >= WAIVER_ER12_MIN && er24 >= WAIVER_ER24_FLOOR)) return false;
    }
    {
      let sum = 0;
      let cnt = 0;
      for (const s of this.assets.values())
        if (s.closes.length > ER_N) {
          sum += this.effRatio(s, ER_N);
          cnt += 1;
        }
      if (cnt > 0 && sum / cnt < ER_AVG_MIN) {
        let sum12 = 0;
        let cnt12 = 0;
        for (const s of this.assets.values())
          if (s.closes.length > MOM_N) {
            sum12 += this.effRatio(s, MOM_N);
            cnt12 += 1;
          }
        if (!(thrustMkt && cnt12 > 0 && sum12 / cnt12 >= WAIVER_ER12_AVG)) return false;
      }
    }
    if (this.momentum(st, MOM_N) < MOM_MIN) return false;
    if (this.momentum(st, MOM_SHORT_N) < MOM_SHORT_MIN) return false;
    if (!this.longMomentumOk(st)) return false;
    if (n > BREAK_N) {
      let hi = 0;
      for (let i = n - 1 - BREAK_N; i < n - 1; i++) if (st.closes[i] > hi) hi = st.closes[i];
      if (cf < hi * (1 + BREAK_MARGIN)) {
        // Thrust substitute: strong own momentum stands in for the breakout on a pullback.
        if (!(thrustMkt && this.momentum(st, MOM_N) >= WAIVER_M12)) return false;
      }
    }
    const { up, tot } = this.uptrendCount();
    if (tot >= 2 && up < MIN_UP_ASSETS) return false;
    return true;
  }

  considerEntry(st: AssetState, t: number, cf: number, dd: number, asset: string): Decision {
    const n = st.closes.length;
    if (n < WARMUP) return HOLD;
    // prize-eligibility fallback: guarantee a filled trade
    if (this.filledTrades === 0 && this.step >= FALLBACK_STEP) return this.fallbackEntry(st, t);
    if (this.step >= TOTAL_STEPS - NO_ENTRY_TAIL) return HOLD;
    if (dd > BREAKER_SOFT && this.breakerUntil < 0) {
      this.breakerUntil = this.step + BREAKER_COOL;
      return HOLD;
    }
    if (this.step < this.breakerUntil) return HOLD;
    const lead = this.leader();
    const isLeader = asset === lead.asset;
    // Reclaim re-entry: two closes back above the exit peak under market thrust repair a shakeout.
    const exitPeak = this.exitPeak.get(asset);
    if (exitPeak !== undefined && this.step - (this.exitStep.get(asset) ?? -99) <= RECLAIM_WINDOW) {
      const ok =
        cf > exitPeak &&
        (isLeader || this.momentum(st, MOM_N) >= lead.m12 - RECLAIM_MARGIN) &&
        this.avgM12() >= WAIVER_AVG_M12;
      const count = ok ? (this.reclaimCount.get(asset) ?? 0) + 1 : 0;
      this.reclaimCount.set(asset, count);
      if (ok && count >= RECLAIM_CONFIRM && this.exposure() < MAX_EXPOSURE) {
        const dec = this.tryBuy(st, t, RECLAIM_SIZE);
        if (dec.action === 'buy') {
          st.sat = false;
          this.exitPeak.delete(asset);
          this.reclaimCount.set(asset, 0);
        }
        return dec;
      }
      if (ok) return HOLD;
    }
    const waived = this.step <= (this.switchIn.get(asset) ?? -1);
    if (this.step < st.cooldownUntil && !waived) return HOLD;
    if (!this.signalOk(st, cf)) {
      st.streak = 0;
      return HOLD;
    }
    st.streak += 1;
    if (st.streak < PERSIST_K) return HOLD;
    // Qualified. Near-leader assets enter at full size; weaker qualifiers are satellites. A qualified
    // asset blocked only by capital/slot gates stays primed (streak = PERSIST_K - 1) instead of
    // re-proving persistence from scratch.
    const m12 = this.momentum(st, MOM_N);
    let near = m12 >= lead.m12 - CONC_MARGIN;
    if (!near && this.step <= this.rotUntil && this.prevM12.size > 0) {
      const ranked = [...this.prevM12.values()].sort((a, b) => b - a);
      if (ranked.length >= 2 && (this.prevM12.get(asset) ?? -Infinity) >= ranked[1] - ROT_TOP2_MARGIN) near = true;
    }
    const { up } = this.uptrendCount();
    const vol = this.volatility(st);
    let size = SIZE_BASE * (VOL_REF / Math.max(vol, 1e-9)) ** VOL_POW;
    if (size > SIZE_BASE) size = SIZE_BASE;
    if (up >= 3) size *= BREADTH_BOOST;
    size = Math.max(20, Math.min(SIZE_MAX, Math.floor(size)));
    if (!near) {
      size = Math.min(size, SAT_SIZE);
      const slotFree = this.satExposure() < SAT_SLOT;
      const satOk = slotFree && (this.leaderGain() > SAT_LEADER_GAIN || waived || this.exposure() < 0.25);
      if (!satOk) {
        // Satellite switch: a much stronger candidate takes the slot from the weakest held satellite.
        let weakAsset: string | null = null;
        let weakM = Infinity;
        for (const [a, s] of this.assets) {
          if (s.qty > 0n && s.sat) {
            const m = this.momentum(s, MOM_N);
            if (m < weakM) {
              weakM = m;
              weakAsset = a;
            }
          }
        }
        if (weakAsset !== null && m12 > weakM + SAT_SWITCH_GAP) {
          this.switchOut = weakAsset;
          this.switchIn.set(asset, this.step + 5);
        }
        st.streak = PERSIST_K - 1;
        return HOLD;
      }
    } else if (this.exposure() >= MAX_EXPOSURE) {
      st.streak = PERSIST_K - 1;
      return HOLD;
    }
    const dec = this.tryBuy(st, t, size);
    if (dec.action === 'buy') {
      st.sat = !near;
      st.streak = 0;
    } else {
      st.streak = PERSIST_K - 1;
    }
    return dec;
  }

  /** Late-window probe so the entry is prize-eligible (needs at least one filled trade). */
  fallbackEntry(st: AssetState, t: number): Decision {
    if (this.step >= TOTAL_STEPS - 2) return HOLD;
    if (this.exposure() >= MAX_EXPOSURE) return HOLD;
    // only probe the relatively strongest asset
    let best = -Infinity;
    for (const s of this.assets.values())
      if (s.closes.length > MOM_N) best = Math.max(best, this.momentum(s, MOM_N));
    if (best === -Infinity || this.momentum(st, MOM_N) < best) return HOLD;
    const loosened =
      st.emaF !== null && st.emaS !== null && st.emaF > st.emaS && this.momentum(st, MOM_N) > FALLBACK_MOM_MIN;
    if (!loosened && this.step < HARD_FALLBACK_STEP) return HOLD;
    const dec = this.tryBuy(st, t, PROBE_SIZE);
    if (dec.action === 'buy') st.probe = true;
    return dec;
  }
}

function parseCandle(line: string): Candle | null {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return null;
  }
  if (c === null || typeof c !== 'object') return null;
  const { asset, t, open, close } = c;
  if (typeof asset !== 'string' || !Number.isSafeInteger(t)) return null;
  if (typeof open !== 'string' || typeof close !== 'string') return null;
  if (!/^[0-9]{1,20}$/.test(open) || !/^[0-9]{1,20}$/.test(close)) return null;
  return { asset, t: t as number, o: BigInt(open), c: BigInt(close) };
}

/** Every line of stdin, split on "\n" alone; a last line with no newline is yielded too. */
async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

const bot = new Bot();
for await (const line of stdinLines()) {
  const candle = parseCandle(line);
  const dec = candle === null ? HOLD : bot.decide(candle);
  if (!process.stdout.write(`${JSON.stringify(dec)}\n`))
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
}
