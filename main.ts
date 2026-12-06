// BTC Ledger v9 — concentrated rotation bot with a deep-dip sleeve.
// Long-only. Trades ETH, SOL and RAY quoted in BTC on 15-minute candles.
// Score: final BTC x (1 - worst drawdown). Mirrors the ledger's exact
// integer accounting internally (next-open fills, 0.3% fee, percent-of-
// holdings sizing, pending buys reserving cash) so decisions are
// identical across runs. No randomness, no clock, no network.
import { createInterface } from "node:readline";

const ASSETS = ["ETH", "SOL", "RAY"];
const P = 1000000000000n; // pBTC per BTC / qty units per whole asset

type Pos = {
  qty: bigint;
  entryPx: number;
  entryStep: number;
  peakPx: number;
  peakGain: number;
  mode: "trend" | "dip";
  fromDip: boolean;
  entryDepth: number;
  trimmed: boolean;
  extArmed: boolean;
  shockTrimmed: boolean;
  pbArmed: boolean;
  ytrailTrimmed: boolean;
  avgAdded: boolean;
};
type Pending =
  | { kind: "buy"; spend: bigint; mode: "trend" | "dip"; entryDepth: number }
  | { kind: "sell"; qty: bigint; gain: number; frac: number };
type Ind = {
  r2: number; r4: number; r8: number; r12: number; r24: number; r48: number;
  sig: number; score: number; lk: number; er32: number;
  depth32: number; depth48: number; sma32: number;
  emaF: number; emaS: number; close: number; n: number;
};
type Snap = {
  full: boolean; leader: string;
  avgR4: number; avgR8: number; avgR12: number; avgR24: number; avgR48: number;
  breadth: number; inds: Record<string, Ind>;
};

const closes: Record<string, number[]> = { ETH: [], SOL: [], RAY: [] };
const emaF: Record<string, number> = { ETH: 0, SOL: 0, RAY: 0 };
const emaS: Record<string, number> = { ETH: 0, SOL: 0, RAY: 0 };
const latest: Record<string, number> = { ETH: 0, SOL: 0, RAY: 0 };
const pos: Record<string, Pos | null> = { ETH: null, SOL: null, RAY: null };
const pending: Record<string, Pending | null> = { ETH: null, SOL: null, RAY: null };
const armed: Record<string, { step: number; depth: number }> = {
  ETH: { step: -1, depth: 0 }, SOL: { step: -1, depth: 0 }, RAY: { step: -1, depth: 0 },
};
const lastExit: Record<string, { step: number; gain: number; peakPx: number }> = {
  ETH: { step: -99, gain: 0, peakPx: 0 }, SOL: { step: -99, gain: 0, peakPx: 0 }, RAY: { step: -99, gain: 0, peakPx: 0 },
};

let btc = P;
let curStep = -1;
let stepCount = -1; // steps are counted by distinct t values, first line of a step increments
let lastT = 0;
let snap: Snap | null = null;
let peakE = Number(P);
let coolUntil = -1;
let dipCoolUntil = -1;
let dipStreak = 0;
let fills = 0;
let rotFlagStep = -99;
let rotFlagFrom = "";
const exitHist: { step: number; gain: number }[] = [];

function ind(a: string): Ind {
  const cs = closes[a];
  const n = cs.length;
  const ret = (k: number) => (n > k ? cs[n - 1] / cs[n - 1 - k] - 1 : 0);
  let sig = 0.003;
  const from = Math.max(1, n - 24);
  if (n - from >= 8) {
    let m = 0;
    const rs: number[] = [];
    for (let i = from; i < n; i++) { const r = Math.log(cs[i] / cs[i - 1]); rs.push(r); m += r; }
    m /= rs.length;
    let v = 0;
    for (const r of rs) v += (r - m) * (r - m);
    sig = Math.max(0.0012, Math.sqrt(v / rs.length));
  }
  const score = 0.5 * ret(4) / (2 * sig) + 0.5 * ret(12) / (sig * Math.sqrt(12));
  const lk = (0.45 * ret(4) + 0.35 * ret(12) + 0.20 * ret(24)) / Math.sqrt(sig / 0.003);
  const er = (k: number) => {
    if (n <= k) return 0;
    let path = 0;
    for (let i = n - k; i < n; i++) path += Math.abs(cs[i] - cs[i - 1]);
    return path > 0 ? Math.abs(cs[n - 1] - cs[n - 1 - k]) / path : 0;
  };
  let s32 = 0; const m32 = Math.min(n, 32);
  for (let i = n - m32; i < n; i++) s32 += cs[i];
  const sma32 = s32 / m32;
  let s48 = 0; const m48 = Math.min(n, 48);
  for (let i = n - m48; i < n; i++) s48 += cs[i];
  const sma48 = s48 / m48;
  return {
    r2: ret(2), r4: ret(4), r8: ret(8), r12: ret(12), r24: ret(24), r48: ret(48),
    sig, score, lk, er32: er(32),
    depth32: sma32 / cs[n - 1] - 1, depth48: sma48 / cs[n - 1] - 1, sma32,
    emaF: emaF[a], emaS: emaS[a], close: cs[n - 1], n,
  };
}

function snapshot(): Snap | null {
  const inds: Record<string, Ind> = {};
  for (const a of ASSETS) if (closes[a].length >= 25) inds[a] = ind(a);
  if (Object.keys(inds).length < 3) return null;
  let leader = ASSETS[0];
  for (const a of ASSETS) if (inds[a].lk > inds[leader].lk) leader = a;
  const avg = (f: (i: Ind) => number) => ASSETS.reduce((s, a) => s + f(inds[a]), 0) / 3;
  return {
    full: ASSETS.every((a) => closes[a].length >= 49),
    leader,
    avgR4: avg((i) => i.r4), avgR8: avg((i) => i.r8), avgR12: avg((i) => i.r12),
    avgR24: avg((i) => i.r24), avgR48: avg((i) => i.r48),
    breadth: ASSETS.filter((a) => inds[a].r4 > 0).length,
    inds,
  };
}

function equity(): bigint {
  let e = btc;
  for (const a of ASSETS) {
    const p = pos[a];
    if (p && latest[a] > 0) e += (p.qty * BigInt(Math.round(latest[a]))) / P;
  }
  return e;
}

function riskScale(s: number): number {
  let losses = 0;
  for (const e of exitHist) if (s - e.step <= 64 && e.gain < 0) losses++;
  return losses >= 3 ? 0.30 : losses >= 2 ? 0.45 : 1.0;
}

function volSize(basePct: number, sig: number): number {
  const f = Math.sqrt(0.0035 / Math.max(sig, 0.0012));
  return Math.max(0.45, Math.min(0.92, (basePct / 100) * f));
}

type Decision = { action: "hold" } | { action: "buy" | "sell"; pct: number };
const HOLD: Decision = { action: "hold" };

function doBuy(a: string, frac: number, E: bigint, mode: "trend" | "dip", entryDepth: number): Decision {
  let reserved = 0n;
  for (const x of ASSETS) {
    const p = pending[x];
    if (p && p.kind === "buy") reserved += p.spend;
  }
  const cash = btc - reserved;
  const eNum = Number(E);
  let spend = frac * eNum;
  const cashNum = Number(cash);
  if (spend > cashNum) spend = cashNum;
  const leftover = cashNum - spend;
  if (leftover > 0.05 * eNum && leftover < 0.20 * eNum) spend += leftover - 0.03 * eNum;
  if (spend <= 0) return HOLD;
  let pct = Math.max(20, Math.min(100, Math.floor((spend / eNum) * 100)));
  let spend2 = (E * BigInt(pct)) / 100n;
  if (spend2 > cash) {
    pct = Math.floor((cashNum / eNum) * 100);
    if (pct < 20) return HOLD;
    spend2 = (E * BigInt(pct)) / 100n;
  }
  pending[a] = { kind: "buy", spend: spend2, mode, entryDepth };
  return { action: "buy", pct };
}

function doSell(a: string, frac: number, E: bigint, gain: number): Decision {
  const p = pos[a];
  if (!p) return HOLD;
  const pv = (p.qty * BigInt(Math.round(latest[a]))) / P;
  const pct = frac >= 0.99 ? 100 : Math.max(20, Math.min(100, Math.ceil((frac * Number(pv)) / Number(E) * 100)));
  const want = (E * BigInt(pct)) / 100n;
  let q = (want * P) / BigInt(Math.round(latest[a]));
  if (q > p.qty) q = p.qty;
  if (q <= 0n) return HOLD;
  pending[a] = { kind: "sell", qty: q, gain, frac };
  return { action: "sell", pct };
}

function applyFill(a: string, open: number, s: number): void {
  const p = pending[a];
  if (!p) return;
  pending[a] = null;
  const openB = BigInt(Math.round(open));
  if (p.kind === "buy") {
    const q = ((p.spend * 9970n) / 10000n * P) / openB;
    if (q > 0n) {
      btc -= p.spend;
      fills++;
      const old = pos[a];
      if (!old) {
        pos[a] = {
          qty: q, entryPx: open, entryStep: s, peakPx: open, peakGain: 0,
          mode: p.mode, fromDip: p.mode === "dip", entryDepth: p.entryDepth, trimmed: false, extArmed: true,
          shockTrimmed: false, pbArmed: true, ytrailTrimmed: false, avgAdded: false,
        };
      } else {
        const newQty = old.qty + q;
        old.entryPx = (old.entryPx * Number(old.qty) + open * Number(q)) / Number(newQty);
        old.qty = newQty;
      }
    }
  } else {
    const old = pos[a];
    if (!old) return;
    const q = p.qty < old.qty ? p.qty : old.qty;
    if (q > 0n) {
      btc += ((q * openB) / P * 9970n) / 10000n;
      fills++;
      old.qty -= q;
      if (old.qty <= 0n || p.frac >= 0.99) {
        if (p.gain >= 0) dipStreak = 0;
        else if (old.mode === "dip") {
          dipStreak++;
          if (dipStreak >= 2) { dipCoolUntil = s + 32; dipStreak = 0; }
        }
        if (old.mode === "dip") dipCoolUntil = Math.max(dipCoolUntil, s + 16);
        exitHist.push({ step: s, gain: p.gain });
        lastExit[a] = { step: s, gain: p.gain, peakPx: old.peakPx };
        pos[a] = null;
      } else {
        old.trimmed = true;
      }
    }
  }
}

function decide(a: string, t: number, open: number, close: number): Decision {
  if (t !== lastT) { lastT = t; stepCount++; }
  const s = stepCount;
  if (s !== curStep) { curStep = s; snap = snapshot(); }
  applyFill(a, open, s);
  closes[a].push(close);
  latest[a] = close;
  const aF = 2 / 7, aS = 2 / 25;
  emaF[a] = closes[a].length === 1 ? close : emaF[a] + aF * (close - emaF[a]);
  emaS[a] = closes[a].length === 1 ? close : emaS[a] + aS * (close - emaS[a]);
  const E = equity();
  const eNum = Number(E);
  if (eNum > peakE) peakE = eNum;
  const dd = 1 - eNum / peakE;
  const me = ind(a);
  const sn = snap;
  // Arm deep dips (48-candle mean depth, or 32-candle depth beyond vol).
  if (me.depth48 >= 0.012 || me.depth32 >= Math.max(0.011, 3.0 * me.sig)) {
    const d = Math.max(me.depth48, me.depth32);
    const prev = armed[a];
    armed[a] = { step: s, depth: s - prev.step <= 5 ? Math.max(prev.depth, d) : d };
  }
  const ps = pos[a];
  if (ps) {
    const gain = close / ps.entryPx - 1;
    if (close >= ps.peakPx) { ps.peakPx = close; ps.pbArmed = true; ps.ytrailTrimmed = false; }
    if (gain > ps.peakGain) ps.peakGain = gain;
    const age = s - ps.entryStep;
    const endgame = s >= 262;
    // Portfolio drawdown breaker.
    if (dd > 0.045) {
      peakE = eNum;
      if (sn && sn.avgR12 < 0) { coolUntil = s + 24; return doSell(a, 1.0, E, gain); }
      return doSell(a, 0.5, E, gain);
    }
    if (gain <= -0.03) return doSell(a, 1.0, E, gain); // hard stop
    if (me.r2 <= -0.03) return doSell(a, 1.0, E, gain); // shock: full exit
    if (me.r2 <= -0.02 && close < me.emaF && !ps.shockTrimmed) {
      ps.shockTrimmed = true;
      return doSell(a, 0.5, E, gain); // shock: trim half once
    }
    if (ps.mode === "dip") {
      const stop = -Math.min(0.018, Math.max(0.012, 3.0 * me.sig));
      if (gain <= stop) return doSell(a, 1.0, E, gain);
      // Convert to a trend position when the bounce becomes a trend birth.
      if (me.r24 >= 0.012 && close > me.emaS && me.r8 > 0 && sn && sn.avgR12 > 0) {
        ps.mode = "trend";
      } else {
        if (gain >= 0.024) return doSell(a, 1.0, E, gain); // dip profit target
        if (gain >= 0.015 && sn && sn.avgR24 < 0) return doSell(a, 1.0, E, gain); // take profit
        if (age >= 40 && gain < 0.005 && me.r24 < 0.005 && me.depth48 < 0.008) return doSell(a, 1.0, E, gain); // stale dip
        if (sn && sn.avgR48 < -0.03) return doSell(a, 1.0, E, gain); // regime break
        // Averaging-down add: price fell materially below entry while still
        // deep versus the 48-bar average and the fall has paused.
        if (!ps.avgAdded && age <= 48 && me.r2 > 0
            && ((close < ps.entryPx * 0.988 && me.depth48 >= 0.009)
                || (me.depth48 >= ps.entryDepth + 0.006 && gain > -0.012))) {
          ps.avgAdded = true;
          return doBuy(a, 0.25, E, "dip", ps.entryDepth);
        }
        return HOLD;
      }
    }
    // Trend exits: few and wide, so melt-up pullbacks do not churn the position.
    if (!endgame) {
      if (ps.fromDip && age >= 20 && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < 1.4 && !ps.ytrailTrimmed) {
        ps.ytrailTrimmed = true;
        return doSell(a, 0.5, E, gain); // converted-dip rollover trim
      }
      if (!ps.fromDip && age >= 4 && gain <= -0.008 && me.score < 0.5 && sn && sn.avgR24 < 0.01) return doSell(a, 1.0, E, gain); // fast-fail
      if (ps.peakGain >= 0.015 && gain <= 0.002 && me.score < 0.8) return doSell(a, 1.0, E, gain); // breakeven lock
      if (age < 48 && ps.peakGain >= 0.02 && sn && sn.avgR24 < 0.02) {
        // Young positions (chop spikes) get a tighter, graduated trail.
        const ytrail = Math.min(0.03, Math.max(0.018, 3.5 * me.sig));
        if (close < ps.peakPx * (1 - ytrail - 0.012) || (close < ps.peakPx * (1 - ytrail) && me.r12 < -0.01)) {
          return doSell(a, 1.0, E, gain);
        }
        if (close < ps.peakPx * (1 - ytrail) && !ps.ytrailTrimmed) {
          ps.ytrailTrimmed = true;
          return doSell(a, 0.5, E, gain);
        }
        if (gain >= 0.018 && me.r8 < 0 && me.score < 1.2) return doSell(a, 1.0, E, gain); // harvest a stalled spike
      }
      const trail = Math.min(0.055, Math.max(0.03, 5.0 * me.sig));
      if (close < ps.peakPx * (1 - trail) && me.r12 < 0.005) return doSell(a, 1.0, E, gain);
      if (close < me.emaS * 0.99 && me.r24 < -0.015) return doSell(a, 1.0, E, gain); // trend break
      if (sn && sn.leader !== a) {
        const li = sn.inds[sn.leader];
        const leaderExp = pos[sn.leader] ? Number((pos[sn.leader]!.qty * BigInt(Math.round(latest[sn.leader]))) / P) / eNum : 0;
        // Rotate only to a leader that is strong in absolute terms, not merely less weak.
        if (age >= 8 && leaderExp < 0.55 && !(s - lastExit[sn.leader].step < 12 && lastExit[sn.leader].gain > 0.08 && li.score < 1.2) && li.lk >= me.lk + 0.005 && li.r8 >= 0.012 && li.r24 >= 0.015 && me.r8 < 0.005) {
          rotFlagStep = s; rotFlagFrom = a;
          return doSell(a, 1.0, E, gain); // leadership rotated away
        }
      }
      if (age >= 96 && gain < 0.01) return doSell(a, 1.0, E, gain); // time stop
    }
    if (endgame && s >= 270 && gain > 0.02 && me.r4 > 0.017 && !ps.trimmed) return doSell(a, 0.5, E, gain); // endgame spike trim
    // Extension trim: bank part of a stretched winner; also in the endgame.
    const stretch = me.emaF > 0 ? close / me.emaF - 1 : 0;
    if (stretch < 0.01) ps.extArmed = true;
    const extThr = endgame ? 0.018 : 0.013;
    if (ps.extArmed && gain > 0.045 && stretch > extThr && !(endgame && ps.trimmed)) {
      ps.extArmed = false;
      // Parabolic exhaustion: an extreme gain stretched far above the fast
      // EMA exits fully; the freed cash rotates into fresher thrust legs.
      if (gain > 0.085 && stretch > 0.02) return doSell(a, 1.0, E, gain);
      return doSell(a, 0.5, E, gain);
    }
    // Adds: buy back trims on pullbacks, confirm winners, add pullbacks in trends.
    const exp = eNum > 0 ? Number((ps.qty * BigInt(Math.round(close))) / P) / eNum : 0;
    if (s < 280 && exp < 0.90) {
      if (ps.trimmed && stretch <= 0.005 && close < ps.peakPx * 0.985 && me.score >= 1.0 && me.r4 >= 0 && me.r24 > 0.005 && sn && sn.leader === a) {
        ps.trimmed = false;
        return doBuy(a, 0.30, E, "trend", 0);
      }
      if (ps.trimmed && s < 262 && me.score >= 1.5 && me.r8 >= 0.02 && sn && sn.leader === a) {
        ps.trimmed = false;
        return doBuy(a, 0.35, E, "trend", 0);
      }
      if (!ps.trimmed && age >= 2 && gain > 0 && exp < 0.60 && me.score >= 0.9 && sn && sn.avgR4 >= 0.002 && (sn.avgR24 >= 0.02 || gain > 0.015) && !(gain > 0.02 && me.r24 < 0.02)) {
        return doBuy(a, 0.25, E, "trend", 0);
      }
      if (gain > -0.025 && close < ps.peakPx * 0.985 && me.depth48 >= 0.006 && me.r2 > 0 && sn && sn.avgR48 > -0.02 && exp < 0.75) {
        return doBuy(a, exp < 0.60 ? 0.40 : 0.25, E, "trend", 0);
      }
      if (ps.pbArmed && gain > 0.01 && close < ps.peakPx * (1 - 0.018) && close > me.emaS && me.r24 >= 0.01) {
        ps.pbArmed = false;
        return doBuy(a, 0.25, E, "trend", 0);
      }
    }
    return HOLD;
  }
  // ---- Entries (flat in this asset; single-coin concentration overall) ----
  if (pending[a]) return HOLD;
  if (s >= 274) {
    if (fills === 0 && !ASSETS.some((x) => pending[x]) && s <= 285) return doBuy(a, 0.20, E, "trend", 0);
    return HOLD;
  }
  if (s < coolUntil || !sn) return HOLD;
  const softBlock = dd > 0.03;
  if (fills === 0 && s >= 248 && sn.leader === a && me.emaF > me.emaS) return doBuy(a, 0.20, E, "trend", 0);
  const heldAny = ASSETS.some((x) => pos[x] || (pending[x] && pending[x]!.kind === "buy"));
  if (heldAny) {
    let expTotal = 0;
    for (const x of ASSETS) if (pos[x]) expTotal += Number((pos[x]!.qty * BigInt(Math.round(latest[x]))) / P) / eNum;
    // Trim-funded second leg: after an extension trim, freed cash may fund a
    // second asset whose own thrust is strong, while total exposure stays capped.
    let pendExp = 0;
    for (const x of ASSETS) { const pp = pending[x]; if (pp && pp.kind === "buy") pendExp += Number(pp.spend) / eNum; }
    const basketCool = lastExit[a].gain > 0.08 ? 12 : lastExit[a].gain < 0 ? 6 : 3;
    if (sn.full && sn.avgR4 >= 0.007 && sn.avgR12 >= 0.002 && sn.breadth >= 2 && sn.avgR24 >= 0.015 && me.score >= 0.8 && me.r8 >= 0.012 && expTotal + pendExp < 0.65 && s - lastExit[a].step >= basketCool && s < 262) {
      return doBuy(a, 0.38 * riskScale(s), E, "trend", 0);
    }
    const anyTrimmed = ASSETS.some((x) => pos[x] && pos[x]!.trimmed);
    if (anyTrimmed && sn.full && me.score >= 1.2 && me.r8 >= 0.025 && s < 274 && expTotal < 0.60) {
      return doBuy(a, 0.35 * riskScale(s), E, "trend", 0);
    }
    // Dip second position: while a dip position is held, a second asset's
    // deep dip may be bought at reduced size if total exposure stays capped.
    const anyDip = ASSETS.some((x) => pos[x] && pos[x]!.mode === "dip");
    const arm2 = armed[a];
    if (anyDip && sn.full && expTotal < 0.70 && arm2.step >= 0 && s - arm2.step <= 5 && arm2.depth >= 0.018
        && s >= dipCoolUntil) {
      const cs2 = closes[a];
      const paused2 = me.r2 > 0 && cs2.length >= 2 && cs2[cs2.length - 1] > cs2[cs2.length - 2];
      if (paused2 && sn.breadth <= 1 && me.score > -1.5 && me.sig <= 0.007 && sn.avgR48 > -0.02 && sn.avgR12 > -0.018 && sn.avgR24 > -0.01 && me.r24 > -0.032) {
        return doBuy(a, 0.35 * riskScale(s), E, "dip", arm2.depth);
      }
    }
    return HOLD;
  }
  const es = lastExit[a].step, eg = lastExit[a].gain;
  if (s - es < (eg > 0.08 ? 12 : eg < 0 ? 6 : 3)) return HOLD;
  const scale = riskScale(s);
  // Rotation entry: leadership just rotated away from another asset.
  if (sn.full && sn.leader === a && s - rotFlagStep <= 3 && rotFlagFrom !== a && me.score >= 0.7) {
    return doBuy(a, volSize(75, me.sig) * scale, E, "trend", 0);
  }
  // Re-entry after a winning exit while the uptrend thrust persists.
  if (sn.full && s - es > 0 && s - es <= 20 && eg > 0 && close > me.emaS && sn.avgR24 >= 0.012 && me.r24 >= 0.01
      && sn.avgR4 >= 0.007 && sn.avgR12 >= 0.002 && sn.breadth >= 2) {
    return doBuy(a, volSize(70, me.sig) * scale, E, "trend", 0);
  }
  // Thrust basket entry: with cash available (e.g. after a parabolic exit),
  // any asset with its own strong thrust may enter, not only the leader.
  const thrustNow = sn.full && sn.avgR4 >= 0.007 && sn.avgR12 >= 0.002 && sn.breadth >= 2;
  if (thrustNow && sn.avgR24 >= 0.015 && me.score >= 0.8 && me.r8 >= 0.012) {
    if (!(softBlock && me.score < 1.5)) return doBuy(a, 0.46 * scale, E, "trend", 0);
  }
  // Thrust entry: common-factor move, leader only.
  const thrust = sn.full && sn.avgR4 >= 0.007 && sn.avgR12 >= 0.002 && sn.breadth >= 2;
  if (sn.leader === a && thrust && me.r8 >= 0.01 && me.score >= 0.9) {
    if (!(softBlock && me.score < 1.5)) return doBuy(a, volSize(70, me.sig) * scale, E, "trend", 0);
  }
  // Grind entry: steady leader trend without a thrust bar.
  if (sn.full && sn.leader === a && me.r24 >= 0.018 && sn.avgR24 >= 0.008 && me.er32 >= 0.35
      && me.emaF > me.emaS && !softBlock) {
    return doBuy(a, volSize(60, me.sig) * scale, E, "trend", 0);
  }
  // Deep-dip entry: armed depth, fall paused, no freefall regime. Requires
  // full-history indicators so the regime gates are meaningful.
  const arm = armed[a];
  if (arm.step >= 0 && s - arm.step <= 5 && s >= dipCoolUntil) {
    const cs = closes[a];
    const paused = me.r2 > 0 && cs.length >= 2 && cs[cs.length - 1] > cs[cs.length - 2];
    if (paused && sn.breadth <= 1 && me.score > -1.5 && me.sig <= 0.007 && sn.avgR48 > -0.02 && sn.avgR12 > -0.018 && sn.avgR24 > -0.01 && me.r24 > -0.032 && (sn.full || (arm.depth >= 0.014 && sn.avgR12 <= -0.005))) {
      if (!(softBlock && arm.depth < 0.015)) {
        const base = arm.depth >= 0.03 ? 40 : arm.depth >= 0.022 && sn.avgR48 > -0.006 ? 95 : arm.depth >= 0.014 && me.sig <= 0.0035 ? 95 : arm.depth >= 0.014 ? 75 : 52;
        return doBuy(a, (base / 100) * scale, E, "dip", arm.depth);
      }
    }
  }
  return HOLD;
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line: string) => {
  let d: Decision = HOLD;
  try {
    const x = JSON.parse(line);
    const a = String(x.asset);
    if (ASSETS.includes(a)) {
      d = decide(a, Number(x.t), Number(x.open), Number(x.close));
    }
  } catch {
    d = HOLD;
  }
  process.stdout.write(JSON.stringify(d) + "\n");
});
