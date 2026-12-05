// BTC Ledger bot v6: cross-sectional momentum allocation with a mean-reversion dip sleeve,
// shock exits and a two-tier drawdown breaker, on BTC-quoted 15-minute candles.
//
// Protocol (agent-fun/btc-ledger/v1): read one JSON candle line per asset per 15-minute step on
// stdin, answer exactly one JSON decision line per input line on stdout, exit when stdin closes.
// Prices are integer pBTC (10^-12 BTC) per whole unit, sent as decimal strings.
//
// Strategy (see STRATEGY.md): long-only against BTC. The score is final BTC times (1 - worst
// drawdown) and every trade costs at least 20% of holdings plus a 0.3% fee, so the bot is built
// around selectivity first and capture second. Three sleeves share one risk shell:
//
// - Ignition sleeve: when the cross-asset average 1-hour and 3-hour momentum clear thrust bars
//   with breadth (a common-factor move, not a single-asset spike), assets enter staged toward
//   cross-sectional target weights. Targets come from a volatility-normalized momentum score
//   (3-hour, 1-hour and 8-hour returns over 24-candle volatility), soft-thresholded, powered,
//   leader-boosted and capped per asset. Weak thrust and single-asset thrust open only 20%
//   probes, which are upgraded or cut quickly. Adds follow the target weights under confirmation
//   gates, with a cash reserve so one asset's adds cannot starve another asset's entry, and
//   stranded sub-20% cash is deployed into the current buy instead of sitting idle.
// - Dip sleeve: in a range regime (32/48/96-candle returns bounded), an asset that falls at
//   least about 1% below its 48-candle mean (or 32-candle early on) arms a dip entry; entry
//   waits for the fall to pause, sizes by armed depth under a joint dip budget, and is blocked
//   in freefall, in high volatility, while momentum is still deeply negative, and while the
//   portfolio is in drawdown unless the dip is deep. A dip that deepens past its armed depth
//   buys one averaging-down tranche. Dip exits take profit at a fixed gain or on a mean touch,
//   stop out at a volatility-scaled stop, time out when the bounce is spent, and convert into
//   trend positions when the bounce thrusts with breadth — so a dip that turns into a trend
//   birth is held, not sold.
// - Trend sleeve: a steady grind (96-candle return with a high 32-candle efficiency ratio)
//   enters without a thrust bar, and persistent high-score trends enter on a persistence count.
//
// Risk shell: a volatility-scaled trailing stop with graduated derisking (tightened once a
// position's peak gain is large, so large winners lock in early on a rollover), shock exits on
// 15/30-minute drops, a breakeven lock, fast-fail and stall exits for unconfirmed entries, a
// rollover profit-take, trend-decay and time stops, rotation out of a fading holding into a much
// stronger flat asset, a soft drawdown breaker (entries and adds block beyond a drawdown bar;
// strong ignition may override) and a hard breaker (flatten beyond a deeper bar, cool down, then
// re-enter at reduced size), a losing-streak breaker, volatility-target entry scaling, and an
// end-of-window hold that keeps winners to the close-sale while still allowing strong-score
// adds — except that late in the window a winner stretched over its 12-candle EMA sells half
// into strength once, after which late adds stop (no time remains to recover a late drawdown).
// A late fallback probe guarantees at least one filled trade (the prize-eligibility bar).
//
// The bot mirrors the ledger's exact integer accounting (fills at the next candle's open, 0.3%
// fee, percent-of-holdings sizing, pending-order cash reservation) so its internal equity
// estimate tracks the official one. Everything is deterministic: no randomness, no clock, no
// network, no imports. Money math is BigInt; indicators use ordinary double arithmetic on the
// same inputs every run, so two runs decide identically. Any unexpected internal error answers
// hold for that line instead of crashing, and the process exits 0 when stdin closes.

const P = 10n ** 12n; // pBTC per BTC; also quantity units per whole asset unit
const STEP_MS = 15 * 60_000;
const TOTAL = 288; // window length fixed by the rules

function value(q: bigint, p: bigint): bigint {
  return (q * p) / P;
}
function afterFee(x: bigint): bigint {
  return (x * 9970n) / 10000n;
}
/** Python-style floor division for BigInt (divisor positive here). */
function floorDiv(a: bigint, b: bigint): bigint {
  const q = a / b;
  return a % b !== 0n && a < 0n !== b < 0n ? q - 1n : q;
}
/** Python round(): round half to even. Inputs here are non-negative. */
function pyRound(x: number): number {
  const f = Math.floor(x);
  const d = x - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

// --- strategy parameters (chosen on broad plateaus, see STRATEGY.md) ---
const PR = {
  warmup: 20,
  ign_r4: 0.008, ign_r12: 0.003, ign_breadth: 2, ign_score: 0.8,
  strong_r4: 0.010, strong_r12: 0.004,
  ign_own_r4: 0.015, ign_prev_r4: 0.003,
  trend_score: 2.0, trend_r12: 0.008, trend_er: 0.45, trend_avg12: 0.004, trend_persist: 2,
  w_soft: 0.1, w_power: 0.75, leader_boost: 2.2, sc_r32_w: 0.0,
  target_ign: 0.99, target_trend: 0.75, cap_asset: 0.55,
  er_avg_min: 0.28, min_weight: 0.18,
  ign_stage: 0.30, trend_stage: 0.25, reclaim_size: 0.30, add_cap: 40,
  dip_on: 1, dip_vol_mult: 2.2, dip_gain: 0.026, dip_age: 24, dip_stop: 0.013,
  dip_budget: 0.80, dip_exp_cap: 0.65, dip_depth_floor: 0.010, dip_dd_block: 0.005,
  dip_sc_floor: -1.6, dip_touch_gain: 0.014,
  vol_ref: 0.0035, vt_ref: 0.0032,
  trail_mult: 3.5, trail_min: 0.017, trail_max: 0.026,
  pp_gain: 0.07, pp_trail: 0.015,
  hard_stop: 0.025, shock1: -0.018, shock2: -0.026, shock_full: -0.032,
  roll_gain: 0.012, roll_score: 0.65, roll_r12: 0.016,
  time_stop: 48,
  breaker_soft: 0.022, breaker_hard: 0.030, breaker_cool: 32,
  streak_cool: 24, streak_max: 2,
  cooldown: 3, loss_cooldown: 6,
  end_no_entry: 274, end_hold_from: 262,
  late_from: 268, late_ext: 0.012, late_ext_gain: 0.05, late_trim_frac: 0.5,
  fallback_step: 250, hard_fallback: 272,
};

type Decision = { action: 'hold' } | { action: 'buy' | 'sell'; pct: number };
const HOLD: Decision = { action: 'hold' };

type Pending = { side: 'buy' | 'sell'; amt: bigint; t: number } | null;

interface AssetState {
  closes: number[]; // BTC-quoted closes as doubles (price / 1e12)
  ema12: number | null;
  ema32: number | null;
  qty: bigint;
  latest: bigint; // latest close, pBTC
  pending: Pending;
  entryStep: number;
  entryClose: number;
  peak: number;
  adds: number;
  lastAdd: number;
  streak: number;
  cooldownUntil: number;
  probe: boolean;
  mode: string;
  negStreak: number;
  derisked: boolean;
  deriskStep: number;
  rollStreak: number;
  stopExit: boolean;
  dipArmedUntil: number;
  dipArmedDepth: number;
  converted: boolean;
  lateTrimmed: boolean;
}

function newAsset(): AssetState {
  return {
    closes: [], ema12: null, ema32: null, qty: 0n, latest: 0n, pending: null,
    entryStep: -1, entryClose: 0, peak: 0, adds: 0, lastAdd: -99,
    streak: 0, cooldownUntil: -1, probe: false, mode: '', negStreak: 0,
    derisked: false, deriskStep: -99, rollStreak: 0, stopExit: false,
    dipArmedUntil: -1, dipArmedDepth: 0, converted: false, lateTrimmed: false,
  };
}

interface Snap {
  score: number; r4: number; r12: number; r32: number; vol: number; er: number;
}

class Bot {
  assets = new Map<string, AssetState>();
  btc: bigint = P;
  step = -1;
  curT: number | null = null;
  eqPeak: number = Number(P);
  breakerUntil = -1;
  filled = 0;
  riskUntil = -1;
  exitPeak = new Map<string, number>();
  exitStep = new Map<string, number>();
  prev = new Map<string, Snap>();
  prevMarket: [number, number, number, number, number] = [0, 0, 0, 0, 0]; // avg4, avg12, br4, avg32, avgEr
  lossStreak = 0;
  streakUntil = -1;

  st(a: string): AssetState {
    let s = this.assets.get(a);
    if (s === undefined) {
      s = newAsset();
      this.assets.set(a, s);
    }
    return s;
  }

  equity(): bigint {
    let e = this.btc;
    for (const s of this.assets.values()) if (s.qty > 0n) e += value(s.qty, s.latest);
    return e;
  }
  exposure(): number {
    const e = this.equity();
    if (e <= 0n) return 0;
    let v = 0n;
    for (const s of this.assets.values()) if (s.qty > 0n) v += value(s.qty, s.latest);
    return Number(v) / Number(e);
  }
  weight(s: AssetState): number {
    const e = this.equity();
    if (e <= 0n || s.qty <= 0n) return 0;
    return Number(value(s.qty, s.latest)) / Number(e);
  }
  reserved(): bigint {
    let r = 0n;
    for (const s of this.assets.values())
      if (s.pending !== null && s.pending.side === 'buy') r += s.pending.amt;
    return r;
  }

  applyPending(s: AssetState, t: number, o: bigint, c: bigint): void {
    const pend = s.pending;
    s.pending = null;
    if (pend === null) return;
    if (t !== pend.t + STEP_MS) return; // no candle at the next step: the order lapses
    if (pend.side === 'buy') {
      const q = (afterFee(pend.amt) * P) / o;
      if (q <= 0n) return;
      this.btc -= pend.amt;
      if (s.qty === 0n) {
        s.entryStep = this.step;
        s.entryClose = Number(c) / 1e12;
        s.peak = s.entryClose;
        s.adds = 0;
        s.lastAdd = this.step - 1;
        s.derisked = false;
        s.negStreak = 0;
        s.rollStreak = 0;
        s.lateTrimmed = false;
      }
      s.qty += q;
      this.filled += 1;
    } else {
      this.btc += afterFee(value(pend.amt, o));
      s.qty -= pend.amt;
      this.filled += 1;
      if (s.qty <= 0n) {
        s.qty = 0n;
        s.probe = false;
        s.mode = '';
        s.derisked = false;
        s.stopExit = false;
      }
    }
  }

  ret(s: AssetState, n: number): number {
    const h = s.closes;
    if (h.length <= n) return 0;
    return h[h.length - 1] / h[h.length - 1 - n] - 1;
  }
  vol(s: AssetState, n = 24): number {
    const h = s.closes;
    const m = Math.min(h.length - 1, n);
    if (m < 4) return PR.vol_ref;
    const rets: number[] = [];
    for (let i = h.length - m; i < h.length; i++) rets.push(Math.log(h[i] / h[i - 1]));
    const mu = rets.reduce((a, b) => a + b, 0) / rets.length;
    const varr = rets.reduce((a, r) => a + (r - mu) * (r - mu), 0) / rets.length;
    return Math.max(Math.sqrt(varr), 1e-4);
  }
  er(s: AssetState, n = 16): number {
    const h = s.closes;
    if (h.length <= n) return 0;
    let path = 0;
    for (let i = h.length - n; i < h.length; i++) path += Math.abs(h[i] - h[i - 1]);
    return path > 0 ? Math.abs(h[h.length - 1] - h[h.length - 1 - n]) / path : 0;
  }
  score(s: AssetState): number {
    const v = this.vol(s);
    const w32 = PR.sc_r32_w;
    return (
      (0.55 - w32 * 0.55) * (this.ret(s, 12) / (v * Math.sqrt(12))) +
      (0.45 - w32 * 0.45) * (this.ret(s, 4) / (v * 2)) +
      w32 * (this.ret(s, 32) / (v * Math.sqrt(32)))
    );
  }

  snapshot(): void {
    const snap = new Map<string, Snap>();
    for (const [a, s] of this.assets) {
      if (s.closes.length > 12) {
        snap.set(a, {
          score: this.score(s), r4: this.ret(s, 4), r12: this.ret(s, 12),
          r32: this.ret(s, 32), vol: this.vol(s), er: this.er(s),
        });
      }
    }
    if (snap.size > 0) {
      const xs = [...snap.values()];
      const avg = (f: (x: Snap) => number) => xs.reduce((acc, x) => acc + f(x), 0) / xs.length;
      this.prevMarket = [
        avg((x) => x.r4), avg((x) => x.r12),
        xs.filter((x) => x.r4 > 0).length,
        avg((x) => x.r32), avg((x) => x.er),
      ];
    }
    this.prev = snap;
  }

  targetWeights(regimeTarget: number): Map<string, number> {
    const raw = new Map<string, number>();
    for (const [a, x] of this.prev) {
      raw.set(a, Math.pow(Math.max(x.score - PR.w_soft, 0), PR.w_power) * Math.sqrt(PR.vol_ref / Math.max(x.vol, 1e-4)));
    }
    if (raw.size > 0) {
      let lead = '';
      let best = -Infinity;
      for (const [a, v] of raw) if (v > best) { best = v; lead = a; }
      raw.set(lead, (raw.get(lead) as number) * PR.leader_boost);
    }
    let tot = 0;
    for (const v of raw.values()) tot += v;
    if (tot <= 0) return new Map();
    const w = new Map<string, number>();
    for (const [a, v] of raw) w.set(a, (regimeTarget * v) / tot);
    let excess = 0;
    for (const [a, v] of w) {
      if (v > PR.cap_asset) {
        excess += v - PR.cap_asset;
        w.set(a, PR.cap_asset);
      }
    }
    if (excess > 0) {
      const unc = [...w.entries()].filter(([, v]) => v < PR.cap_asset).map(([a]) => a);
      if (unc.length > 0) {
        const share = excess / unc.length;
        for (const a of unc) w.set(a, Math.min(PR.cap_asset, (w.get(a) as number) + share));
      }
    }
    return w;
  }

  tryBuy(s: AssetState, t: number, sizeIn: number): Decision | null {
    let size = sizeIn;
    if (this.step < this.riskUntil) size = Math.max(20, Math.trunc(size * 0.6));
    const vols: number[] = [];
    for (const x of this.assets.values()) if (x.closes.length >= 25) vols.push(this.vol(x));
    if (vols.length > 0) {
      const mv = vols.reduce((a, b) => a + b, 0) / vols.length;
      if (mv > PR.vt_ref) size = Math.max(20, Math.trunc((size * PR.vt_ref) / mv)); // vol-target: shrink entries when the tape is wild
    }
    size = Math.max(20, Math.min(100, Math.trunc(size)));
    const e = this.equity();
    const avail = this.btc - this.reserved();
    if (floorDiv(e * BigInt(size), 100n) > avail) {
      size = e > 0n ? Number(floorDiv(avail * 100n, e)) : 0;
      if (size < 20) return null;
    }
    let spend = floorDiv(e * BigInt(size), 100n);
    const leftover = avail - spend;
    if (floorDiv(e, 100n) < leftover && leftover < floorDiv(e * 20n, 100n)) {
      // deploy stranded sub-20% cash into this buy instead of leaving it idle
      const size2 = Number(floorDiv((avail - floorDiv(e, 100n)) * 100n, e));
      if (size2 > size) {
        size = Math.min(100, size2);
        spend = floorDiv(e * BigInt(size), 100n);
      }
    }
    s.pending = { side: 'buy', amt: spend, t };
    return { action: 'buy', pct: size };
  }

  sellAll(s: AssetState, t: number, asset: string): Decision {
    this.exitPeak.set(asset, s.peak);
    this.exitStep.set(asset, this.step);
    s.pending = { side: 'sell', amt: s.qty, t };
    const losing = s.entryClose > 0 && s.closes[s.closes.length - 1] < s.entryClose * 1.006;
    const cd = s.mode === 'dip' ? (s.stopExit ? 8 : 3) : losing ? PR.loss_cooldown : PR.cooldown;
    s.cooldownUntil = this.step + cd;
    if (!s.probe && s.mode !== 'dip') {
      if (losing) {
        this.lossStreak += 1;
        if (this.lossStreak >= PR.streak_max) {
          this.streakUntil = this.step + PR.streak_cool;
          this.lossStreak = 0;
        }
      } else {
        this.lossStreak = 0;
      }
    }
    return { action: 'sell', pct: 100 };
  }

  sellFrac(s: AssetState, t: number, frac: number): Decision | null {
    const w = this.weight(s);
    const pct = Math.max(20, Math.min(100, pyRound(frac * w * 100)));
    const e = this.equity();
    const want = floorDiv(e * BigInt(pct), 100n);
    let q = s.latest > 0n ? (want * P) / s.latest : 0n;
    if (q <= 0n) return null;
    if (q >= s.qty) q = s.qty;
    s.pending = { side: 'sell', amt: q, t };
    return { action: 'sell', pct };
  }

  decide(asset: string, t: number, o: bigint, c: bigint): Decision {
    const s = this.st(asset);
    if (t !== this.curT) {
      this.snapshot();
      this.curT = t;
      this.step += 1;
    }
    this.applyPending(s, t, o, c);
    s.latest = c;
    const cf = Number(c) / 1e12;
    s.closes.push(cf);
    const a12 = 2 / 13;
    const a32 = 2 / 33;
    if (s.ema12 === null || s.ema32 === null) {
      s.ema12 = cf;
      s.ema32 = cf;
    } else {
      s.ema12 += a12 * (cf - s.ema12);
      s.ema32 += a32 * (cf - s.ema32);
    }
    const eq = Number(this.equity());
    if (eq > this.eqPeak) this.eqPeak = eq;
    if (this.breakerUntil >= 0 && this.step >= this.breakerUntil) {
      this.eqPeak = eq;
      this.breakerUntil = -1;
    }
    const dd = this.eqPeak > 0 ? (this.eqPeak - eq) / this.eqPeak : 0;
    try {
      const dec = s.qty > 0n ? this.manage(s, t, cf, dd, asset) : this.entry(s, t, cf, dd, asset);
      return dec ?? HOLD;
    } catch {
      return HOLD;
    }
  }

  strongIgnition(): boolean {
    const [avg4, avg12, br4] = this.prevMarket;
    return avg4 >= PR.strong_r4 && avg12 >= PR.strong_r12 && br4 >= PR.ign_breadth;
  }
  weakIgnition(): boolean {
    const [avg4, avg12, br4] = this.prevMarket;
    return avg4 >= PR.ign_r4 && avg12 >= PR.ign_r12 && br4 >= PR.ign_breadth;
  }
  ignition(): boolean {
    return this.strongIgnition() || this.weakIgnition();
  }

  manage(s: AssetState, t: number, cf: number, dd: number, asset: string): Decision | null {
    if (cf > s.peak) s.peak = cf;
    const age = this.step - s.entryStep;
    const v = this.vol(s);
    const gain = s.entryClose > 0 ? cf / s.entryClose - 1 : 0;
    const gainPeak = s.entryClose > 0 ? s.peak / s.entryClose - 1 : 0;
    const sc = this.score(s);
    const endHold = this.step >= PR.end_hold_from && !s.probe;
    if (dd > PR.breaker_hard) {
      this.breakerUntil = this.step + PR.breaker_cool;
      this.riskUntil = this.step + 64;
      this.lossStreak = 0;
      return this.sellAll(s, t, asset);
    }
    const h = s.closes;
    const r1 = h.length >= 2 ? h[h.length - 1] / h[h.length - 2] - 1 : 0;
    const r2 = h.length >= 3 ? h[h.length - 1] / h[h.length - 3] - 1 : 0;
    const hs = s.probe ? 0.012 : endHold ? 0.03 : Math.min(Math.max(PR.hard_stop, 5.5 * v), 0.035);
    if (cf < s.entryClose * (1 - hs)) return this.sellAll(s, t, asset);
    if (s.mode === 'dip') return this.dipManage(s, t, cf, asset);
    if (r2 < PR.shock_full || r1 < PR.shock1 - 0.008) return this.sellAll(s, t, asset);
    if (r1 < PR.shock1 || r2 < PR.shock2) {
      if (endHold) {
        // late window: hold through noise, the close-sale prices it
      } else if (s.derisked) {
        return this.sellAll(s, t, asset);
      } else {
        s.derisked = true;
        s.deriskStep = this.step;
        return this.sellFrac(s, t, 0.5);
      }
    }
    if (s.derisked && this.step > s.deriskStep) {
      if (
        this.step >= s.deriskStep + 2 &&
        ((sc < 0.65 && this.ret(s, 4) < 0 && this.ret(s, 12) < 0.016) || (sc < 0 && this.ret(s, 12) < 0))
      ) {
        return this.sellAll(s, t, asset);
      }
      if (this.ret(s, 4) > 0.004 && sc > 0.8) s.derisked = false;
    }
    if (s.mode === 'probe_ign' && this.strongIgnition()) s.mode = 'ign';
    if (endHold) {
      // Late-window extension trim: late in the window there is no time to recover a drawdown,
      // so a winning position stretched above its 12-candle EMA sells half into strength, once
      // per position. After any position has trimmed, late adds stop portfolio-wide: re-levering
      // into another asset would undo the de-risking the trim just bought.
      if (
        this.step >= PR.late_from && !s.lateTrimmed && gain > PR.late_ext_gain &&
        cf > (s.ema12 as number) * (1 + PR.late_ext)
      ) {
        s.lateTrimmed = true;
        return this.sellFrac(s, t, PR.late_trim_frac);
      }
      // late window: hold winners to the close-sale; adds only on strong score
      const anyLateTrim = [...this.assets.values()].some((x) => x.lateTrimmed);
      if (sc > 1.2 && this.step < 280 && this.step - s.lastAdd >= 2 && !anyLateTrim) {
        const target = this.targetWeights(PR.target_ign);
        const tw = target.get(asset) ?? 0;
        const cw = this.weight(s);
        if (tw - cw >= 0.05) {
          const dec = this.tryBuy(s, t, Math.min(PR.add_cap, pyRound((tw - cw) * 100)));
          if (dec !== null) {
            s.adds += 1;
            s.lastAdd = this.step;
          }
          return dec;
        }
      }
      return null;
    }
    let trail = Math.min(Math.max(PR.trail_mult * v, PR.trail_min), PR.trail_max);
    if (s.probe) trail = 0.012;
    // profit-protect: a position whose peak gain is large gets a tighter first-stage trail, so
    // a big winner that rolls over locks in half early instead of riding the full band down;
    // the deeper full-exit band tightens with it.
    if (gainPeak > PR.pp_gain) trail = Math.min(trail, PR.pp_trail);
    if (cf < s.peak * (1 - trail - 0.012)) return this.sellAll(s, t, asset);
    if (cf < s.peak * (1 - trail) && (sc < 0.5 || this.ret(s, 4) < -0.002)) {
      if (s.derisked) return this.sellAll(s, t, asset);
      s.derisked = true;
      s.deriskStep = this.step;
      return this.sellFrac(s, t, 0.5);
    }
    if (gainPeak > 0.02 && cf < s.entryClose * 1.003 && sc < 0.5) return this.sellAll(s, t, asset);
    // fast-fail: unconfirmed ignition/trend that is dead after a few steps
    if ((s.mode === 'ign' || s.mode === 'trend' || s.mode === 'probe_ign') && age >= 4 && gain < 0 && sc < 0.8 && this.ret(s, 12) < 0.012) {
      return this.sellAll(s, t, asset);
    }
    // stall exit: an ignition/trend that goes nowhere for 14 steps frees the capital
    if ((s.mode === 'ign' || s.mode === 'trend' || s.mode === 'probe_ign') && age >= 14 && gain < 0.006 && sc < 0.8) {
      return this.sellAll(s, t, asset);
    }
    // rollover profit-take: graduated (half first, rest on persistence)
    const others12: number[] = [];
    for (const [a2, x] of this.prev) if (a2 !== asset) others12.push(x.r12);
    const othersAvg = others12.length > 0 ? others12.reduce((a, b) => a + b, 0) / others12.length : 0;
    const rollPxOk = othersAvg >= 0.008 ? cf < (s.ema32 as number) * 1.008 : cf < (s.ema12 as number) * 1.006;
    if (gain > PR.roll_gain && this.ret(s, 4) < 0 && sc < PR.roll_score && this.ret(s, 12) < PR.roll_r12 && rollPxOk) {
      s.rollStreak += 1;
      if (s.rollStreak >= 2) {
        if (s.derisked) return this.sellAll(s, t, asset);
        s.derisked = true;
        s.deriskStep = this.step;
        s.rollStreak = 0;
        return this.sellFrac(s, t, 0.5);
      }
    } else {
      s.rollStreak = 0;
    }
    s.negStreak = sc < 0 ? s.negStreak + 1 : 0;
    if (s.negStreak >= 2 && this.ret(s, 12) < 0 && age >= 6) return this.sellAll(s, t, asset);
    if (age >= PR.time_stop && gain < 0.004) return this.sellAll(s, t, asset);
    if (age >= 8 && sc < 0) {
      for (const [a2, x] of this.prev) {
        if (a2 !== asset && x.score > 1.8 && (this.assets.get(a2) as AssetState).qty === 0n) {
          return this.sellAll(s, t, asset);
        }
      }
    }
    // pullback add: buy a 1.5% dip inside a winning trend
    if (
      !s.probe && (s.mode === 'ign' || s.mode === 'trend') && gain > 0.01 && cf < s.peak * 0.985 &&
      sc > 0.8 && this.step - s.lastAdd >= 6 && this.exposure() < 0.98 && dd <= PR.breaker_soft
    ) {
      const dec = this.tryBuy(s, t, 20);
      if (dec !== null) {
        s.adds += 1;
        s.lastAdd = this.step;
      }
      return dec;
    }
    // adds toward target
    if (!s.probe && this.step < TOTAL - 8 && this.step >= this.breakerUntil) {
      const ign = this.ignition();
      const target = this.targetWeights(ign ? PR.target_ign : PR.target_trend);
      const tw = target.get(asset) ?? 0;
      const cw = this.weight(s);
      const [avg4] = this.prevMarket;
      const gap = ign && avg4 > 0.008 ? 1 : 2;
      if (this.step - s.lastAdd < gap) return null;
      if (s.converted && gain < 0.012) return null;
      let confirmed: boolean;
      if (s.mode === 'probe_ign') {
        confirmed = sc > 1.8 && gain > 0.005;
      } else if (age <= 6) {
        confirmed = avg4 > 0.004 && sc > 1.2;
      } else {
        confirmed =
          (sc > 0.8 && this.ret(s, 4) > -0.003 && gain >= 0.004) ||
          (s.mode === 'trend' && sc > 0.3 && this.er(s, 32) > 0.4 && gain > 0);
      }
      let softBlock = dd > PR.breaker_soft && !(gain > 0.015 && sc > 1.2);
      if (this.step < this.streakUntil && !(gain > 0.015 && sc > 1.2)) softBlock = true;
      if (!softBlock && confirmed && tw - cw >= 0.05 && cf > s.entryClose * 0.998 && s.adds < 5) {
        let addSize = Math.min(PR.add_cap, pyRound((tw - cw) * 100));
        if (tw - cw >= 0.15 && sc > 1.2) addSize = Math.max(addSize, 25);
        const eNow = this.equity();
        const availNow = this.btc - this.reserved();
        let othersNeed = false;
        for (const [a2, x2] of this.assets) {
          if (a2 !== asset && (target.get(a2) ?? 0) - this.weight(x2) >= 0.15) othersNeed = true;
        }
        if (othersNeed && availNow - floorDiv(eNow * BigInt(addSize), 100n) < floorDiv(eNow * 20n, 100n)) {
          addSize = Number(floorDiv((availNow - floorDiv(eNow * 20n, 100n)) * 100n, eNow));
          if (addSize < 20) return null;
        }
        const dec = this.tryBuy(s, t, addSize);
        if (dec !== null) {
          s.adds += 1;
          s.lastAdd = this.step;
        }
        return dec;
      }
    }
    return null;
  }

  entry(s: AssetState, t: number, cf: number, dd: number, asset: string): Decision | null {
    if (s.closes.length < PR.warmup) return null;
    if (this.filled === 0 && this.step >= PR.fallback_step) return this.fallback(s, t, asset);
    if (this.step >= PR.end_no_entry) return null;
    if (this.step < this.breakerUntil) return null;
    const sc = this.score(s);
    const [avg4, avg12, , , avgEr] = this.prevMarket;
    if (this.step < this.streakUntil) {
      if (this.strongIgnition() && sc >= 1.2) {
        this.streakUntil = -1;
        this.lossStreak = 0;
      } else {
        return null;
      }
    }
    // soft DD block, overridden only by strong fresh ignition
    if (dd > PR.breaker_soft && !(this.strongIgnition() && sc >= 1.2)) return null;
    let reclaim = false;
    const ep = this.exitPeak.get(asset);
    if (
      ep !== undefined && this.step - (this.exitStep.get(asset) ?? -99) <= 10 &&
      cf > ep && sc > 1.6 && this.strongIgnition()
    ) {
      reclaim = true;
    }
    if (this.step < s.cooldownUntil && !reclaim) return null;
    const trendOk =
      sc >= PR.trend_score && this.ret(s, 12) >= PR.trend_r12 && this.er(s) >= PR.trend_er &&
      avg12 >= PR.trend_avg12 && (s.ema12 as number) > (s.ema32 as number);
    s.streak = trendOk ? s.streak + 1 : 0;
    let mode = '';
    const erOk = avgEr >= PR.er_avg_min || this.er(s) >= 0.35;
    const ownThrust = this.ret(s, 4) >= PR.ign_own_r4 && avg4 >= PR.ign_prev_r4 && avg12 >= 0.006 && sc >= 1.2;
    if (this.strongIgnition() && sc >= PR.ign_score && erOk) {
      mode = 'ign';
    } else if (reclaim && erOk) {
      mode = 'reclaim';
    } else if ((this.weakIgnition() && sc >= PR.ign_score && erOk) || (ownThrust && erOk)) {
      mode = 'probe_ign';
    } else if (s.streak >= PR.trend_persist) {
      mode = 'trend';
    } else if (
      s.closes.length > 96 && this.ret(s, 96) > 0.012 && this.er(s, 32) > 0.4 && this.ret(s, 4) > 0.003 &&
      s.ema12 !== null && s.ema32 !== null && s.ema12 > s.ema32 && avg12 > 0.002 && sc > 0.3
    ) {
      mode = 'trend'; // steady grind: efficiency-ratio trend without a thrust bar
    }
    if (mode === '') {
      if (PR.dip_on) return this.dipEntry(s, t, cf, asset);
      return null;
    }
    const target = this.targetWeights(mode === 'ign' || mode === 'probe_ign' ? PR.target_ign : PR.target_trend);
    let tw = target.get(asset) ?? 0;
    if (mode === 'ign') {
      tw = tw > 0 ? Math.min(tw, PR.ign_stage) : PR.ign_stage;
    } else if (mode === 'probe_ign') {
      tw = 0.2;
    } else if (mode === 'trend') {
      tw = tw > 0 ? Math.min(tw, PR.trend_stage) : PR.trend_stage;
    } else {
      tw = tw > 0 ? Math.min(Math.max(tw, PR.reclaim_size), 0.3) : PR.reclaim_size;
    }
    if (tw < PR.min_weight && mode !== 'reclaim') {
      const ranked = [...this.prev.entries()].sort((a, b) => b[1].score - a[1].score);
      if (ranked.length === 0 || ranked[0][0] !== asset) return null;
      tw = Math.max(tw, 0.22);
    }
    const dec = this.tryBuy(s, t, pyRound(tw * 100));
    if (dec !== null) {
      s.mode = mode;
      s.streak = 0;
    }
    return dec;
  }

  sma(s: AssetState, n = 20): number {
    const h = s.closes;
    if (h.length < n) return h.length > 0 ? h[h.length - 1] : 0;
    let sum = 0;
    for (let i = h.length - n; i < h.length; i++) sum += h[i];
    return sum / n;
  }

  rangeRegime(s: AssetState): boolean {
    const n = s.closes.length > 96 ? 96 : s.closes.length > 48 ? 48 : 32;
    if (s.closes.length <= n) return false;
    if (Math.abs(this.ret(s, n)) >= 0.04) return false;
    const avgs: number[] = [];
    for (const x of this.assets.values()) if (x.closes.length > n) avgs.push(this.ret(x, n));
    if (avgs.length > 0 && Math.abs(avgs.reduce((a, b) => a + b, 0) / avgs.length) >= 0.025) return false;
    return true;
  }

  dipEntry(s: AssetState, t: number, cf: number, asset: string): Decision | null {
    void asset;
    if (this.step < s.cooldownUntil) return null;
    if (!this.rangeRegime(s)) return null;
    if (this.exposure() >= PR.dip_exp_cap) return null;
    const eq = this.equity();
    let dipExp = 0;
    for (const x of this.assets.values()) {
      if (x.mode === 'dip' && x.qty > 0n) dipExp += this.weight(x);
      if (x.mode === 'dip' && x.pending !== null && x.pending.side === 'buy') {
        dipExp += Number(x.pending.amt) / Number(eq);
      }
    }
    if (dipExp >= PR.dip_exp_cap) return null;
    const avg12 = this.prevMarket[1];
    if (avg12 < -0.016) return null; // market in freefall: no dip-buying
    const v = this.vol(s);
    if (v > 0.006) return null; // high-vol chop: dip-buying whipsaws, stand aside
    const depth = cf > 0 ? this.sma(s, s.closes.length >= 48 ? 48 : 32) / cf - 1 : 0;
    if (depth >= Math.max(PR.dip_depth_floor, PR.dip_vol_mult * v)) {
      s.dipArmedUntil = this.step + 3;
      s.dipArmedDepth = Math.max(this.step <= s.dipArmedUntil ? s.dipArmedDepth : 0, depth);
    }
    if (this.step > s.dipArmedUntil || s.dipArmedDepth < 0.004 || depth < 0) return null;
    const h = s.closes;
    const r1 = h.length >= 2 ? h[h.length - 1] / h[h.length - 2] - 1 : 0;
    const paused =
      (this.ret(s, 2) >= -0.0035 && (depth >= 0.015 || r1 > 0)) ||
      r1 > 0.002 ||
      (depth >= 0.014 && this.ret(s, 2) >= -0.004);
    if (!paused) return null; // still falling: wait for the pause
    if (this.score(s) < PR.dip_sc_floor) return null;
    if (depth < 0.01 && this.score(s) <= -0.3) return null; // stale bounce: momentum still falling
    let size = s.dipArmedDepth >= 0.018 ? 55 : s.dipArmedDepth >= 0.012 ? 50 : s.dipArmedDepth >= 0.01 ? 45 : 40;
    size = Math.min(size, Math.trunc((PR.dip_budget - dipExp) * 100));
    if (size < 20) return null;
    const ddNow = this.eqPeak > 0 ? (this.eqPeak - Number(eq)) / this.eqPeak : 0;
    if (ddNow > PR.dip_dd_block && s.dipArmedDepth < 0.018) return null;
    const dec = this.tryBuy(s, t, size);
    if (dec !== null) {
      s.mode = 'dip';
      s.streak = 0;
    }
    return dec;
  }

  dipManage(s: AssetState, t: number, cf: number, asset: string): Decision | null {
    const age = this.step - s.entryStep;
    const gain = s.entryClose > 0 ? cf / s.entryClose - 1 : 0;
    const v = this.vol(s);
    const stop = Math.min(0.016, Math.max(PR.dip_stop, 3.0 * v));
    if (cf < s.entryClose * (1 - stop)) {
      s.stopExit = true;
      return this.sellAll(s, t, asset);
    }
    const depth = cf > 0 ? this.sma(s, s.closes.length >= 48 ? 48 : 32) / cf - 1 : 0;
    const sc = this.score(s);
    // averaging-down add: a dip that deepens at least 0.6% beyond its armed depth within
    // 16 steps (and has not stopped out) buys one more 20% tranche at the better price,
    // while total exposure stays under 75% and the market is not in freefall.
    if (
      s.adds === 0 && age <= 16 && depth >= s.dipArmedDepth + 0.006 &&
      this.exposure() < 0.75 && this.prevMarket[1] >= -0.016
    ) {
      const dec = this.tryBuy(s, t, 20);
      if (dec !== null) {
        s.adds += 1;
        s.lastAdd = this.step;
      }
      return dec;
    }
    if (sc > 1.5 && this.ret(s, 4) > 0.012 && (this.prevMarket[2] >= 2 || this.ret(s, 4) >= 0.016)) {
      s.mode = 'trend';
      s.converted = true; // strong thrust: the dip is a trend birth, hold it
      return null;
    }
    if (sc > 1.2 && this.ret(s, 4) > 0.008 && this.prevMarket[1] > 0 && this.prevMarket[2] >= 2 && gain < 0.01) {
      s.mode = 'trend';
      s.converted = true; // dip turned into a trend: hand over to trend exits
      return null;
    }
    const timeExit =
      (age >= 40 || (age >= PR.dip_age && depth < 0.008 && gain <= 0)) &&
      sc <= 1.0 &&
      !(sc > 0.3 && this.ret(s, 4) > 0);
    if (gain >= PR.dip_gain || timeExit || (gain > PR.dip_touch_gain && cf >= this.sma(s, 32) * 0.999)) {
      return this.sellAll(s, t, asset);
    }
    if (this.prevMarket[1] < -0.016) return this.sellAll(s, t, asset);
    return null;
  }

  fallback(s: AssetState, t: number, asset: string): Decision | null {
    if (this.step >= TOTAL - 2) return null;
    const ranked = [...this.prev.entries()].sort((a, b) => b[1].score - a[1].score);
    if (ranked.length === 0 || ranked[0][0] !== asset) return null;
    if (this.step < PR.hard_fallback) {
      if (!((s.ema12 as number) > (s.ema32 as number) && this.ret(s, 12) > -0.002)) return null;
    }
    const dec = this.tryBuy(s, t, 20);
    if (dec !== null) {
      s.probe = true;
      s.mode = 'probe';
    }
    return dec;
  }
}

interface Candle {
  asset: string;
  t: number;
  o: bigint;
  c: bigint;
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
  let dec: Decision = HOLD;
  try {
    const candle = parseCandle(line);
    if (candle !== null) dec = bot.decide(candle.asset, candle.t, candle.o, candle.c);
  } catch {
    dec = HOLD;
  }
  if (!process.stdout.write(`${JSON.stringify(dec)}\n`)) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
