// BTC Ledger v32 — v31 frame with late-leg staging, a later
// diversify trim, and a stricter grind efficiency gate (below).
// Everything else is v31 unchanged.
//
// v30 kept the v29 frame with melt-regime discipline on the
// rollover and rotation exits, a stale exit for pure-trend entries
// that never worked, and a near-full endgame spike bank.
//
// Long-only bot trading ETH, SOL and RAY quoted in BTC on 15-minute candles.
// Score: final BTC x (1 - worst drawdown). The bot mirrors the ledger's
// exact integer accounting internally (next-open fills, 0.3% fee,
// percent-of-holdings sizing, pending buys reserving cash) so its two
// graded runs decide identically. No randomness, no clock, no network.
//
// Frame (carried from v10 through v26):
//  - Deep-dip entries: an asset 1.3%+ below its 32/48-bar mean whose fall
//    has paused, in a non-freefall regime, bought at volatility-scaled
//    size. Dips exit on a volatility stop locked to entry volatility, on
//    profit targets, or convert into trend positions when the bounce
//    becomes a genuine uptrend. Momentum-turned dip entries (score above
//    -0.2) are staged: 55% now, the remainder on strength confirmation.
//  - Trend entries: cross-asset thrust (breadth + common-factor momentum),
//    efficient grind trends and early trend births, leader-first, sized by
//    inverse volatility with a loss-streak risk scale.
//  - Position management: graduated profit-protect trailing stops, breakeven
//    locks, shock trims, extension trims into parabolic strength, pullback
//    and winner adds, leadership rotation, a portfolio drawdown guard, and
//    a cash-recycling diversify trim that funds a qualified second leg.
//  - Endgame: late vertical moves are trimmed and bought back on the dip;
//    no fresh entries in the last steps; from step 285 a winner up more
//    than 1.5% is banked in full.
//
// v29 changed six rules on top of v28: larger pullback-depth adds
// (55%/35%, cap 85%), a lighter rollover bank (40%), a 12-bar pause
// requirement on dip entries, strength buybacks only at least 1%
// below the peak, mid-tier dip size 85% and trim-funded second leg
// 40% (see PROGRESS.md for the v29 variant ledger).
//
// v30 keeps the v29 frame and changes six rules, each screened on
// the full local battery (practice, mirror, perturbation seeds
// 1-10, segments, block bootstrap) with the combination re-verified
// on held-out perturbation seeds 11-20 and 21-30:
//  - The rollover stands down in a melt regime (common-factor
//    24-bar return at least +3%): inside a broad melt-up a converted
//    dip's fading 4-bar momentum is a pause, not a rollover, and the
//    parabolic exit already handles exhaustion. On perturbed tapes
//    the rollover's full exit fired six steps before the parabolic
//    peak and surrendered the melt's last leg.
//  - Leadership rotation is likewise blocked in a melt regime: when
//    every asset is rising, the leadership ranking is noise, and
//    rotating a working melt leg out at breakeven only pays fees to
//    strand cash the leader cannot absorb.
//  - Pure-trend entries (thrust/grind/birth, never dip-origin) that
//    have not worked after 24 steps — peak gain under 1.5%, still
//    underwater, 12-bar return and score negative — exit in full.
//    A trend entry that has made nothing in six hours is buying the
//    chop that follows; converted dips are exempt, because their
//    pre-melt base is exactly the position the frame exists to hold.
//  - The endgame spike bank sells 98% of the position (was 90%)
//    and triggers on a 0.8% 4-bar thrust (was 1.1%): the stub left
//    behind keeps the thesis anchor (entry price, peak gain) alive
//    for the pullback buyback, while the near-full bank maximizes
//    the size redeployed into the dip that follows a vertical move.
//  - Grind entries size at base 56 (was 64): the grind is the
//    weakest-signal trend entry (steady trend, no thrust bar), and
//    sizing it below thrust and birth entries cuts the stale-grind
//    bleed without blocking the entry.
// Practice 1.1745 (v29: 1.1741), final BTC 1.1934 (1.1930), worst
// drawdown 1.59% (identical), mirror identical at 0.9988,
// perturbation worst 1.1268 (1.1130) with every seed 1-30 at or
// above v29 and bootstrap median/p10/min all higher. See
// PROGRESS.md.
//
// v31 changes one rule: the final-steps profit lock-in also banks
// a winner up more than 1.2% that has faded off its peak (close
// below 99.7% of the peak close, or a negative 4-bar return),
// where v30 required 1.5% outright. On practice the ETH melt leg
// stood at +1.35% at step 285, 0.4% below its peak, and rode the
// forced close down; banking it at the step-286 open instead
// lifts practice to 1.1754 and final BTC to 1.1943. The fade
// condition keeps a winner still making highs invested for its
// last two steps. Every robustness gate is at or above v30:
// mirror, perturbation worst (seeds 1-10), held-out worsts
// (11-20, 21-30), fresh seeds 31-40, segments and block
// bootstrap are identical or higher, and no perturbed tape
// scores below v30. See PROGRESS.md.
//
// v32 changes three rules, each screened on the full local
// battery (practice, mirror, perturbation seeds 1-10, segments,
// block bootstrap) with the combination re-verified on held-out
// perturbation seeds 11-20, 21-30 and fresh seeds 31-40:
//  - The diversify trim waits for a gain above 8.5% (was 6%): a
//    concentrated winner still short of its parabolic zone keeps
//    compounding instead of selling a fifth to fund a second leg
//    a few steps before its own parabolic exit frees all the
//    cash at a higher price. On practice the RAY trim at step
//    245 sold at 23.74 to fund an ETH leg that went sideways
//    while RAY ran to its 24.68 parabolic exit; waiting lets
//    the exit fund both melt legs directly.
//  - Late basket/diversify/thrust-basket legs (step 240+) are
//    staged: 55% of the intended size now, the remainder on a
//    pullback turn, on strength after six steps, or after 12
//    steps if the leg has not broken down. Only the first
//    tranche carries the entry-mark dip that sets the scored
//    drawdown late in the window, and the top-up buys that dip.
//    Staging is cash-aware (the effective intended size is
//    capped by available cash and abandoned when the remainder
//    would fall under the 20% minimum trade), the top-up never
//    fires after a trim or spike bank, and ordinary adds stand
//    down while a staged leg awaits its top-up so they cannot
//    spend the tranche cash at the local top.
//  - Grind entries require efficiency at least 0.36 (was 0.32):
//    the weakest-signal trend entry needs a cleaner path, which
//    blocks the marginal grind that bled on perturbed tapes.
// Practice 1.1865 (v31: 1.1754), final BTC 1.2039 (1.1943),
// worst drawdown 1.44% (1.59%), mirror identical at 0.9988,
// perturbation worst 1.1295 (1.1268), held-out worsts 1.1377
// (1.1346) and 1.0852 (identical), fresh seeds 31-40 mean
// 1.1566 (1.1489), segments and block bootstrap identical.
// See PROGRESS.md.
import { createInterface } from "node:readline";

const ASSETS = ["ETH", "SOL", "RAY"];
const P = 1000000000000n; // pBTC per BTC, and quantity units per whole asset

type Pos = {
  qty: bigint;
  entryPx: number;
  entryStep: number;
  peakPx: number;
  peakGain: number;
  mode: "trend" | "dip";
  fromDip: boolean;
  entryDepth: number;
  entrySig: number;
  trimmed: boolean;
  trimStep: number;
  trimPx: number;
  extArmed: boolean;
  shockTrimmed: boolean;
  pbArmed: boolean;
  ytrailTrimmed: boolean;
  trailTrimmed: boolean;
  spikeDone: boolean;
  lockDone: boolean; // final-steps profit lock-in fired
  legIntended: number; // v32: intended full late-leg size before tranche split (0 = unstaged)
  legTopped: boolean; // v32: leg top-up tranche already bought
  bbIntended: number; // v34: intended full buyback exposure before tranche split (0 = unstaged)
  bbStep: number; // v34: fill step of the buyback first tranche
  bbTopped: boolean; // v34: buyback top-up tranche already bought
  bbPx: number; // v34: first buyback tranche fill price
  dipIntended: number; // v26: intended full dip size before tranche split (0 = unstaged)
  dipTrigPx: number; // v26: close at dip decision (strength anchor)
  dipTopped: boolean; // v26: top-up tranche already bought
  divDone: boolean;
  ddgStep: number;
  convBits: number; // bitmask of conversion qualification over the last 3 steps
  troughPx: number; // lowest close since entry (dip trough-break stop)
  reclaim: boolean; // entered via trough-reclaim re-entry (adds restricted)
  beStreak: number; // consecutive steps the breakeven-lock condition held
  trailStreak: number; // consecutive steps price closed below the trail line
};
type Pending =
  | { kind: "buy"; spend: bigint; mode: "trend" | "dip"; entryDepth: number; sig: number; reclaim?: boolean; dipIntended?: number; dipTrigPx?: number; legIntended?: number; bbIntended?: number }
  | { kind: "sell"; qty: bigint; gain: number; frac: number };
type Ind = {
  r2: number; r4: number; r8: number; r12: number; r24: number; r48: number;
  sig: number; score: number; lk: number; er32: number;
  depth32: number; depth48: number;
  emaF: number; emaS: number; close: number; n: number;
};
type Snap = {
  full: boolean; leader: string;
  avgR4: number; avgR8: number; avgR12: number; avgR24: number; avgR48: number;
  breadth: number; inds: Record<string, Ind>;
};

// ---- strategy parameters ----
const PAR = {
  thrustAvg4: 0.00507, thrustAvg12: 0.00148, thrustR8: 0.010, thrustScore: 0.85,
  grindR24: 0.016, grindAvg24: 0.006, grindEr: 0.36, // v30: grindBase 56 below
  birthR12: 0.010, birthR8: 0.008, birthR24: 0.012, birthEr: 0.30, birthAvg24: 0.006, birthScore: 1.0,
  dipSigMax: 0.0075, dipReg48: -0.020, dipReg12: -0.018, dipReg24: -0.01028, dipR24Min: -0.026,
  dipPauseR4: -0.005, dipMinDepth: 0.011,
  thrustBase: 78, grindBase: 56, birthBase: 58,
  dipBase1: 52, dipBase2: 85, dipBase3: 100, dipVfFloor: 0.62, volRef: 0.0035815,
  hardStop: -0.026, dipStopSig: 2.6, dipStopMin: 0.0135, dipStopMax: 0.022,
  dipTp: 0.024, dipTpSoft: 0.015, softTpR8: 0.01736, softTpHard: 0.02,
  trailSig: 2.4, trailMin: 0.0102, trailMax: 0.032, trailArm: 0.018,
  trailMatureSig: 5.0, trailMatureMin: 0.028,
  beArm: 0.015, beFloor: 0.002,
  shock2: -0.03, shockTrim: -0.025,
  extGain: 0.045, extStretch: 0.013, extThrEnd: 0.022, paraGain: 0.080, paraStretch: 0.02,
  spikeStep: 268, spikeGain: 0.01906, spikeR4: 0.008, spikeFrac: 0.98,
  ddTrim: 0.035, ddExit: 0.05, ddGuard: 0.03,
  armD48: 0.0085, armD32: 0.009, armSig: 2.6, armKeep: 0.008,
  rotGap: 0.006, rotR8: 0.012, rotR24: 0.015,
  endgame: 264, noEntry: 270,
  pbAdd: 0.60514, pbDepth: 0.982, winnerAdd: 0.16, winnerScore: 0.9, winnerExp: 0.60,
  buybackFrac: 0.37326,
  basketFrac: 0.60, basketScore: 0.8, basketR8: 0.012, basketCap: 0.85, tbFrac: 0.46, leg2Frac: 0.40,
  convertR24: 0.012, conv2R12: 0.010, conv2R24: 0.011, rollAge: 20, rollScore: 1.4, rollFrac: 0.4,
  coolWin: 10, coolLoss: 8, coolFlat: 6,
  divFrac: 0.20861, divScore: 1.1, divR8: 0.018,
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
const lastExit: Record<string, { step: number; gain: number }> = {
  ETH: { step: -99, gain: 0 }, SOL: { step: -99, gain: 0 }, RAY: { step: -99, gain: 0 },
};
const lastEntry: Record<string, number> = { ETH: -99, SOL: -99, RAY: -99 };
const lastExitPx: Record<string, number> = { ETH: 0, SOL: 0, RAY: 0 };
const lastExitDip: Record<string, boolean> = { ETH: false, SOL: false, RAY: false };

let btc = P;
let curStep = -1;
let stepCount = -1; // distinct t values seen; the first line of a step increments it
let lastT = 0;
let snap: Snap | null = null;
let peakE = Number(P);
let coolUntil = -1;
let dipCoolUntil = -1;
let dipStreak = 0;
let fills = 0;
let rotFlagStep = -99;
let rotFlagFrom = "";
let divReq: { asset: string; step: number } | null = null;
const exitHist: { step: number; gain: number }[] = [];

function ind(a: string): Ind {
  const cs = closes[a];
  const n = cs.length;
  const ret = (k: number) => (n > k ? cs[n - 1] / cs[n - 1 - k] - 1 : 0);
  // 24-bar log-return volatility, floored so calm tapes still size sanely.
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
  const sma = (k: number) => {
    const m = Math.min(n, k);
    let s = 0;
    for (let i = n - m; i < n; i++) s += cs[i];
    return s / m;
  };
  const s32 = sma(32), s48 = sma(48);
  return {
    r2: ret(2), r4: ret(4), r8: ret(8), r12: ret(12), r24: ret(24), r48: ret(48),
    sig, score, lk, er32: er(32),
    depth32: s32 / cs[n - 1] - 1, depth48: s48 / cs[n - 1] - 1,
    emaF: emaF[a], emaS: emaS[a], close: cs[n - 1], n,
  };
}

// Cross-asset snapshot from closes through the previous step: common-factor
// momentum, breadth and the vol-adjusted leader.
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

// Loss-streak risk scale: after repeated losing exits, size down hard.
function riskScale(s: number): number {
  let losses = 0;
  for (const e of exitHist) if (s - e.step <= 64 && e.gain < 0) losses++;
  return losses >= 3 ? 0.30 : losses >= 2 ? 0.45 : 1.0;
}

function volSize(basePct: number, sig: number): number {
  // Downside-steeper vol scaling: above reference vol, size shrinks with
  // exponent 0.75 (volatility clusters, so high-vol entries carry the
  // drawdown tail); below it, the gentler square-root rule applies.
  const sg = Math.max(sig, 0.0012);
  const f = sg > PAR.volRef ? Math.pow(PAR.volRef / sg, 0.75) : Math.sqrt(PAR.volRef / sg);
  return Math.max(0.45, Math.min(0.88, (basePct / 100) * f));
}

type Decision = { action: "hold" } | { action: "buy" | "sell"; pct: number };
const HOLD: Decision = { action: "hold" };

// Buy `frac` of total holdings. Trend buys that would strand 5-20% cash
// (below the 20% minimum trade) top up to leave 3%; dip buys keep their
// volatility-scaled size (v28: dip buys never top up; see doBuy).
function doBuy(a: string, frac: number, E: bigint, mode: "trend" | "dip", entryDepth: number, reclaim = false, dipIntended = 0, dipTrigPx = 0, legIntended = 0, bbIntended = 0, reserveFrac = 0): Decision {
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
  // Trend buys that would strand 5-20% cash top up to leave 3%. Dip buys
  // keep their volatility-scaled size even when near-full: topping a dip
  // up to 97% undoes the volatility discount on exactly the entries
  // whose size was cut for risk.
  // v32 staged late-leg sizing: the effective intended size is
  // capped by available cash so the first tranche leaves the
  // remainder in cash for the top-up; staging is abandoned (the
  // full effective size buys at once) when the remainder would
  // fall under the 20% minimum trade. Staged buys never take the
  // leave-3% top-up below: stranding the tranche cash is the point.
  if (legIntended > 0) {
    const trancheFrac = frac / legIntended;
    const eff = Math.min(legIntended, cashNum / eNum);
    if (eff * (1 - trancheFrac) >= 0.20) {
      spend = trancheFrac * eff * eNum;
      legIntended = eff;
    } else {
      spend = eff * eNum;
      legIntended = 0;
    }
  } else if (bbIntended > 0) {
    // v34 staged buyback sizing: replicate the unstaged buyback spend
    // (buybackFrac, topped up to leave 3% cash when it would strand
    // 5-20%), then buy only the first tranche of it now. The intended
    // full exposure (tranche target plus the stub the trim left) is
    // recorded so the top-up can complete it on a pullback turn.
    const stubExp = pos[a] ? Number((pos[a]!.qty * BigInt(Math.round(latest[a]))) / P) / eNum : 0;
    let base = frac * eNum;
    if (base > cashNum) base = cashNum;
    const lo = cashNum - base;
    if (lo > 0.05 * eNum && lo < 0.20 * eNum) base += lo - 0.03 * eNum;
    const eff = base / eNum;
    if (eff * 0.28 >= 0.15) {
      spend = 0.72 * base;
      bbIntended = eff + stubExp;
    } else {
      spend = base;
      bbIntended = 0;
    }
  } else if (mode === "trend" && leftover > 0.05 * eNum && leftover < 0.20 * eNum) {
    spend += leftover - 0.03 * eNum;
  }
  // v34: a staged buyback's completion cash is reserved; other adds
  // may spend only the unreserved cash, so a second asset's add
  // cannot strand the top-up below the minimum trade.
  if (reserveFrac > 0) {
    const cap = cashNum - reserveFrac * eNum;
    if (cap < 0.20 * eNum) return HOLD;
    if (spend > cap) spend = cap;
  }
  if (spend <= 0) return HOLD;
  let pct = Math.max(20, Math.min(100, Math.floor((spend / eNum) * 100)));
  let spend2 = (E * BigInt(pct)) / 100n;
  if (spend2 > cash) {
    pct = Math.floor((cashNum / eNum) * 100);
    if (pct < 20) return HOLD;
    spend2 = (E * BigInt(pct)) / 100n;
  }
  pending[a] = { kind: "buy", spend: spend2, mode, entryDepth, sig: ind(a).sig, reclaim, dipIntended, dipTrigPx, legIntended, bbIntended };
  if (!pos[a]) lastEntry[a] = stepCount; // fresh entry: start the churn brake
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

// Apply the pending order for this asset at the candle open, exactly as the
// ledger fills it (0.3% fee, floored integer amounts).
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
          mode: p.mode, fromDip: p.mode === "dip", entryDepth: p.entryDepth, entrySig: p.sig,
          trimmed: false, trimStep: -99, trimPx: 0, extArmed: true,
          shockTrimmed: false, pbArmed: true, ytrailTrimmed: false, trailTrimmed: false,
          spikeDone: false, divDone: false, ddgStep: -99, lockDone: false,
          convBits: 0, beStreak: 0, trailStreak: 0, troughPx: open, reclaim: p.reclaim === true,
          dipIntended: p.dipIntended ?? 0, dipTrigPx: p.dipTrigPx ?? 0, dipTopped: (p.dipIntended ?? 0) <= 0,
          legIntended: p.legIntended ?? 0, legTopped: (p.legIntended ?? 0) <= 0,
          bbIntended: p.bbIntended ?? 0, bbStep: (p.bbIntended ?? 0) > 0 ? s : -99, bbTopped: (p.bbIntended ?? 0) <= 0, bbPx: (p.bbIntended ?? 0) > 0 ? open : 0,
        };
      } else {
        const newQty = old.qty + q;
        // v26 thesis anchor: a staged dip's top-up completes the
        // original thesis, it does not re-anchor it. Blending the
        // top-up price into entryPx would move every gain-based exit
        // (rollover, conversion, breakeven lock) for a position whose
        // thesis entry never changed, so the exit logic keeps reading
        // the first tranche's fill price.
        if ((p.bbIntended ?? 0) > 0) { old.bbIntended = p.bbIntended ?? 0; old.bbStep = s; old.bbTopped = false; old.bbPx = open; }
        if (!(p.mode === "dip" && old.dipIntended > 0)) {
          old.entryPx = (old.entryPx * Number(old.qty) + open * Number(q)) / Number(newQty);
        }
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
        // A losing dip-origin exit cools down dip entries (converted dips
        // included: a failed bounce must not be re-bought immediately).
        if (p.gain >= 0) dipStreak = 0;
        else if (old.fromDip) {
          dipStreak++;
          dipCoolUntil = Math.max(dipCoolUntil, s + 28);
          if (dipStreak >= 2) dipCoolUntil = s + 48;
        }
        if (old.fromDip) dipCoolUntil = Math.max(dipCoolUntil, s + 16);
        exitHist.push({ step: s, gain: p.gain });
        lastExit[a] = { step: s, gain: p.gain };
        lastExitPx[a] = open;
        lastExitDip[a] = old.fromDip;
        pos[a] = null;
      } else {
        old.trimmed = true;
        old.trimStep = s;
        old.trimPx = open;
      }
    }
  }
}

// Manage an open position: stops, profit protection, trims and adds.
function manage(a: string, s: number, close: number, me: Ind, sn: Snap | null, E: bigint, eNum: number, dd: number, ps: Pos): Decision {
  const gain = close / ps.entryPx - 1;
  if (close >= ps.peakPx) { ps.peakPx = close; ps.pbArmed = true; ps.ytrailTrimmed = false; ps.trailTrimmed = false; ps.trailStreak = 0; }
  if (gain > ps.peakGain) ps.peakGain = gain;
  const age = s - ps.entryStep;
  const endgame = s >= Math.max(PAR.endgame, 252);
  // Portfolio drawdown breaker.
  if (dd > PAR.ddExit) {
    peakE = eNum;
    if (sn && sn.avgR12 < 0) { coolUntil = s + 24; return doSell(a, 1.0, E, gain); }
    return doSell(a, 0.5, E, gain);
  }
  if (dd > PAR.ddTrim && gain < 0 && age >= 4) return doSell(a, 0.5, E, gain);
  // Drawdown guard: shave exposure while portfolio drawdown is building.
  // Young positions are exempt (the guard must not strangle a fresh entry
  // before it can work), and a guard trim pauses fresh entries for a
  // while instead of letting the bot trim and immediately buy back.
  if (dd > PAR.ddGuard && gain > -0.015 && age >= 8 && s < 284 && s - ps.ddgStep >= 20) {
    ps.ddgStep = s;
    coolUntil = Math.max(coolUntil, s + 10);
    return doSell(a, 0.3, E, gain);
  }
  if (gain <= PAR.hardStop) return doSell(a, 1.0, E, gain); // hard stop
  // Shock full exit needs trend confirmation too: a two-bar drop that is
  // only print noise must not liquidate the position.
  if (me.r2 <= PAR.shock2 && (close < me.emaS || me.r4 <= -0.015)) return doSell(a, 1.0, E, gain);
  if (me.r2 <= PAR.shockTrim && close < me.emaF && !ps.shockTrimmed) {
    ps.shockTrimmed = true;
    return doSell(a, 0.5, E, gain); // shock: trim half once
  }
  if (ps.mode === "dip") {
    // Stop locked to entry volatility and floored by entry depth: a
    // stabilizing tape must not tighten the stop into the trough. The
    // trigger reads the two-bar mean close, so one noisy print below the
    // stop line cannot liquidate the position on its own.
    const stop = -Math.min(PAR.dipStopMax, Math.max(PAR.dipStopMin, Math.min(0.016, ps.entryDepth * 0.70), PAR.dipStopSig * ps.entrySig));
    const csx = closes[a];
    const smooth = csx.length >= 2 ? (csx[csx.length - 1] + csx[csx.length - 2]) / 2 : close;
    if (close < ps.troughPx) ps.troughPx = close;
    // Two-phase stop. Young dips use the entry-relative stop above. Once
    // a dip has survived 20 steps its thesis is "the fall has paused", so
    // the exit becomes a trough break: a fresh low 0.8% under the
    // established trough falsifies the pause, while slow drift inside the
    // trough range does not. A -3.2% absolute backstop still applies.
    if (age < 20) {
      if (smooth / ps.entryPx - 1 <= stop) return doSell(a, 1.0, E, gain);
    } else if (smooth < ps.troughPx * 0.992 || gain <= -0.032) {
      return doSell(a, 1.0, E, gain);
    }
    // v26 staged-entry top-up: complete the intended dip size once
    // price closes back above the thesis entry price with the regime
    // not collapsing (the bounce has reclaimed the entry, so the
    // top-up buys strength at no worse than the original entry), or
    // once the base has held for 12 steps without breaking down. The
    // strength trigger needs at least two steps of age, so a single
    // noisy close at the entry price cannot complete the size.
    if (!ps.dipTopped && age >= 2 && age <= 24 && gain > -0.008 && close >= ps.entryPx * 1.001 && sn !== null && sn.avgR24 > -0.012) {
      const expNow = eNum > 0 ? Number((ps.qty * BigInt(Math.round(close))) / P) / eNum : 0;
      const rest = ps.dipIntended - expNow;
      ps.dipTopped = true;
      if (rest >= 0.20) return doBuy(a, rest, E, "dip", ps.entryDepth);
    }
    if (!ps.dipTopped && age >= 12 && gain > -0.008 && sn !== null && sn.avgR24 > -0.012) {
      const expNow = eNum > 0 ? Number((ps.qty * BigInt(Math.round(close))) / P) / eNum : 0;
      const rest = ps.dipIntended - expNow;
      ps.dipTopped = true;
      if (rest >= 0.20) return doBuy(a, rest, E, "dip", ps.entryDepth);
    }
    // Convert to a trend position when the bounce becomes a trend birth.
    // Four paths, so no single threshold is load-bearing: (1) 24-bar
    // strength above the slow EMA with the common factor rising, (2) a
    // 12+24-bar joint qualification with positive gain, (3) price back
    // above entry and the fast EMA on broad 12-bar strength, (4) trough
    // reclaim — price 1.5% off its post-entry trough, back above the
    // fast EMA, near breakeven. A strong path-1 qualification converts
    // immediately; otherwise the qualification must appear in at least
    // 2 of the last 3 steps, and while a conversion is pending the dip
    // profit-takes are suppressed so it is not pre-empted by a soft
    // take-profit.
    const conv1 = me.r24 >= PAR.convertR24 && close > me.emaS && me.r8 > 0 && sn !== null && sn.avgR12 > 0;
    const conv2 = me.r12 >= PAR.conv2R12 && me.r24 >= PAR.conv2R24 && me.r8 > 0 && close > me.emaS && sn !== null && sn.avgR12 > 0 && gain > 0.004;
    const conv3 = gain > 0.006 && close > me.emaF && me.r12 >= 0.008 && sn !== null && sn.avgR12 > 0 && sn.avgR24 > -0.004;
    const conv4 = age >= 12 && close >= ps.troughPx * 1.015 && close > me.emaF && me.r8 > 0 && gain > -0.012 && sn !== null && sn.avgR12 > -0.002 && sn.avgR24 > -0.008;
    const convStrong = me.r24 >= PAR.convertR24 + 0.004 && close > me.emaS && me.r8 > 0 && sn !== null && sn.avgR12 > 0;
    ps.convBits = ((ps.convBits << 1) | (conv1 || conv2 || conv3 || conv4 ? 1 : 0)) & 0b111;
    const convCount = (ps.convBits & 1) + ((ps.convBits >> 1) & 1) + ((ps.convBits >> 2) & 1);
    if (convStrong || convCount >= 2) {
      ps.mode = "trend";
    } else if (convCount >= 1 && !(gain >= PAR.dipTpSoft && sn !== null && sn.avgR24 < 0)) {
      return HOLD; // conversion pending: do not take profit into it (unless
      // the regime is weak and the dip already holds a soft-TP profit)
    } else {
      if (gain >= PAR.dipTp) return doSell(a, 1.0, E, gain); // dip profit target
      if (gain >= PAR.dipTpSoft && sn && sn.avgR24 < 0 && (me.r8 < PAR.softTpR8 || gain >= PAR.softTpHard)) {
        return doSell(a, 1.0, E, gain); // take profit into a weak regime
      }
      if (age >= 48 && gain < 0.005 && me.r24 < 0.005 && me.depth48 < 0.004) return doSell(a, 1.0, E, gain); // stale dip
      if (sn && sn.avgR48 < -0.03) return doSell(a, 1.0, E, gain); // regime break
      return HOLD;
    }
  }
  // Trend exits: few and wide, so melt-up pullbacks do not churn the position.
  if (!endgame) {
    // The rollover stands down in a melt regime (common-factor
    // 24-bar return at least +3%): inside a broad melt-up a converted
    // dip's fading momentum is a pause, not a rollover, and the
    // parabolic exit below already handles exhaustion. Without the
    // stand-down the full exit fires a few steps before the
    // parabolic peak and surrenders the melt's last leg.
    if (ps.fromDip && age >= PAR.rollAge && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < PAR.rollScore && !ps.ytrailTrimmed && !(sn && sn.avgR24 >= 0.03)) {
      ps.ytrailTrimmed = true;
      // Momentum merely fading: bank part. Momentum already negative on
      // the 4-bar window: the rollover is confirmed, so exit fully now
      // instead of paying a second fee leg into the trailing stop.
      return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);
    }
    // Diversify trim: a qualified flat asset asked for cash (divReq).
    // The trim waits for a gain above 8.5%: a concentrated winner
    // still short of its parabolic zone keeps compounding instead of
    // selling a fifth to fund a second leg a few steps before its
    // own parabolic exit frees all the cash at a higher price.
    // Inside the parabolic zone the trim stands down: the full parabolic
    // exit is about to free all the cash anyway, and trimming a fifth
    // one step early only sells that slice at a lower price.
    if (!ps.divDone && age >= 16 && gain > 0.085 && sn && sn.avgR24 >= 0.02 && !(gain > PAR.paraGain && ((me.emaF > 0 ? close / me.emaF - 1 : 0) > 0.018 || me.r4 > 0.022))) {
      const expA = eNum > 0 ? Number((ps.qty * BigInt(Math.round(close))) / P) / eNum : 0;
      if (expA > 0.60 && divReq && divReq.asset !== a && s - divReq.step <= 2) {
        ps.divDone = true;
        divReq = null;
        return doSell(a, PAR.divFrac, E, gain);
      }
    }
    if (!ps.fromDip && age >= 4 && gain <= -0.008 && me.score < 0.5 && sn && sn.avgR24 < 0.01) return doSell(a, 1.0, E, gain); // fast-fail
    // Stale pure-trend exit: a thrust/grind/birth entry that has not
    // worked after 24 steps (peak gain under 1.5%, still underwater,
    // 12-bar return and score negative) is buying the chop that
    // follows, so it exits in full. Dip-origin positions are exempt:
    // a converted dip's pre-melt base is exactly the position the
    // frame exists to hold, and the dip stops bound its downside.
    if (!ps.fromDip && age >= 24 && ps.peakGain < 0.015 && gain < 0 && me.r12 < 0 && me.score < 0.8) return doSell(a, 1.0, E, gain);
    // Breakeven lock: the round-trip condition must persist two steps, so a
    // noise spike that fakes a peak cannot arm an exit on the next print.
    ps.beStreak = ps.peakGain >= PAR.beArm && gain <= PAR.beFloor && me.score < 0.8 ? ps.beStreak + 1 : 0;
    if (ps.beStreak >= 2) return doSell(a, 1.0, E, gain);
    // Profit-protect trailing stop: graduated, wide for mature trends. A
    // breach exits fully in one trade; a much deeper breach or a breach
    // with collapsing momentum exits at once.
    if (ps.peakGain >= PAR.trailArm) {
      const mature = age >= 48 || (sn !== null && sn.avgR24 >= 0.02);
      const trail = mature
        ? Math.min(0.05, Math.max(PAR.trailMatureMin, PAR.trailMatureSig * me.sig))
        : Math.min(PAR.trailMax, Math.max(PAR.trailMin, PAR.trailSig * me.sig));
      const belowTrail = close < ps.peakPx * (1 - trail);
      ps.trailStreak = belowTrail ? ps.trailStreak + 1 : 0;
      if (close < ps.peakPx * (1 - trail - 0.024) || (belowTrail && ps.trailStreak >= 2) || (belowTrail && me.r12 < -0.015 && me.score < 0.5)) {
        return doSell(a, 1.0, E, gain);
      }
      if (belowTrail && !ps.trailTrimmed) {
        ps.trailTrimmed = true;
        return doSell(a, 1.0, E, gain);
      }
      if (age < 48 && gain >= 0.018 && me.r8 < 0 && me.score < 1.2 && sn && sn.avgR24 < 0.02) {
        return doSell(a, 1.0, E, gain); // harvest a stalled spike
      }
    }
    if (close < me.emaS * 0.99 && me.r24 < -0.015) return doSell(a, 1.0, E, gain); // trend break
    if (sn && sn.leader !== a) {
      const li = sn.inds[sn.leader];
      const lp = pos[sn.leader];
      const leaderExp = lp ? Number((lp.qty * BigInt(Math.round(latest[sn.leader]))) / P) / eNum : 0;
      const le = lastExit[sn.leader];
      // Rotate only to a leader that is strong in absolute terms.
      // Rotate only out of a stalled holder (gain under 1%): a holder
      // already up 2%+ with an intact trail is not abandoned on a
      // one-step leadership flicker, least of all when the leader is
      // flat and the rotation entry cannot be funded next step.
      // Rotation is also blocked in a melt regime (common-factor
      // 24-bar return at least +3%): when every asset is rising the
      // leadership ranking is noise, and rotating a working melt leg
      // out at breakeven only pays fees to strand cash the leader
      // cannot absorb.
      if (age >= 8 && gain < 0.01 && sn.avgR24 < 0.03 && leaderExp < 0.55 && li.lk >= me.lk + PAR.rotGap && li.r8 >= PAR.rotR8 && li.r24 >= PAR.rotR24 && me.r8 < 0.005
          && !(s - le.step < 12 && le.gain > 0.08 && li.score < 1.2)) {
        rotFlagStep = s; rotFlagFrom = a;
        return doSell(a, 1.0, E, gain); // leadership rotated away
      }
    }
    if (age >= 96 && gain < 0.01) return doSell(a, 1.0, E, gain); // time stop
  }
  // Final-steps profit lock-in: with two steps left a winner up more
  // than 1.5% is banked in full once; a winner up more than 1.2%
  // that has faded off its peak (close below 99.7% of the peak
  // close, or a negative 4-bar return) is banked too. A closing
  // reversal then cannot deepen the scored drawdown, and the
  // forced closing sale would pay the same fee anyway; a winner
  // still making highs keeps its last two steps, because banking
  // it early only sells the close.
  if (s >= 285 && gain > 0.012 && (gain > 0.015 || close < ps.peakPx * 0.997 || me.r4 < 0) && !ps.lockDone) {
    ps.lockDone = true;
    return doSell(a, 1.0, E, gain);
  }
  // Endgame spike trim: bank nearly all of a vertical late move
  // once, buy back the dip. The 2% stub left behind keeps the
  // thesis anchor (entry price, peak gain) alive for the pullback
  // buyback, while the near-full bank maximizes the size
  // redeployed into the dip that follows a vertical move.
  if (s >= Math.min(Math.max(PAR.spikeStep, 264), 272) && gain > PAR.spikeGain && me.r4 > PAR.spikeR4 && !ps.trimmed && !ps.spikeDone) {
    ps.spikeDone = true;
    return doSell(a, PAR.spikeFrac, E, gain);
  }
  // Extension trim: bank part of a stretched winner; parabolic exhaustion
  // exits fully (by stretch or by vertical 4-bar thrust, so no single
  // threshold is load-bearing). Ordinary trims wait for momentum to fade.
  const stretch = me.emaF > 0 ? close / me.emaF - 1 : 0;
  if (stretch < 0.01) ps.extArmed = true;
  const extThr = endgame ? PAR.extThrEnd : PAR.extStretch;
  if (ps.extArmed && gain > PAR.extGain && stretch > extThr && !(endgame && ps.trimmed)) {
    // Parabolic exhaustion waits for confirmed stretch (above 2.3% or a
    // 3.8% 4-bar thrust): the first vertical bar of a melt-up is
    // continuation more often than exhaustion.
    if (gain > PAR.paraGain && (stretch > 0.023 || me.r4 > 0.038) && s < 272) {
      ps.extArmed = false;
      return doSell(a, 1.0, E, gain);
    }
    if (me.r8 < 0.01) {
      ps.extArmed = false;
      return doSell(a, 0.5, E, gain);
    }
  }
  // Adds: disciplined buybacks of trims, winner adds, pullback adds.
  // Reclaim-origin positions may not add until they are seasoned (16+
  // steps) or clearly working (+3%): a reclaim that is only bouncing
  // must not pyramid into a failing tape.
  // v32 staged late-leg top-up: complete the intended leg size on a
  // pullback turn (price at least 0.5% off its peak, turning up on the
  // bar, melt intact), on strength after six steps (price 0.8% above
  // entry with momentum), or after 12 steps if the leg has not broken
  // down. Staging a late leg keeps only the first tranche exposed to
  // the entry-mark dip that sets the scored drawdown, while the
  // top-up buys that dip or confirms the leg at a bounded premium.
  // The top-up never fires after a trim or spike bank (the buyback
  // paths own re-entry then), expires after 16 steps, and is marked
  // done only when its buy is actually placed. While any staged leg
  // awaits its top-up the cash is reserved: ordinary adds stand down
  // so they cannot spend the tranche cash at the local top the
  // staging exists to avoid.
  // v34 staged buyback top-up: complete the intended buyback size
  // on a pullback turn (price off its peak, turning up, melt intact)
  // or after eight steps if the position has not broken down. Only
  // the first tranche marks through the post-buyback dip that sets
  // the scored drawdown; the top-up buys that dip's turn instead.
  if (!ps.bbTopped && ps.bbIntended > 0) {
    const bbAge = s - ps.bbStep;
    if (bbAge > 12) ps.bbTopped = true;
    else if (bbAge >= 2 && s < 283 && gain > -0.03 && sn !== null && sn.avgR24 >= 0.005
        && ((close <= ps.peakPx * 0.995 && closes[a].length >= 2 && close > closes[a][closes[a].length - 2] && me.r2 > -0.002 && (ps.bbPx <= 0 || close <= ps.bbPx * 1.01))
            || (ps.bbPx > 0 && close <= ps.bbPx * 1.001)
            || (bbAge >= 8 && gain > -0.015 && (ps.bbPx <= 0 || close <= ps.bbPx * 1.02)))) {
      const expNow = eNum > 0 ? Number((ps.qty * BigInt(Math.round(close))) / P) / eNum : 0;
      const rest = ps.bbIntended - expNow;
      if (rest >= 0.15) {
        const d = doBuy(a, rest, E, "trend", 0);
        if (d.action === "buy") { ps.bbTopped = true; return d; }
      } else {
        ps.bbTopped = true;
      }
    }
  }
  if (!ps.legTopped && age > 16) ps.legTopped = true;
  if (!ps.legTopped && !ps.trimmed && !ps.spikeDone && age >= 2 && s < 280 && gain > -0.025 && sn !== null && sn.avgR24 >= 0.01
      && ((close <= ps.peakPx * 0.995 && closes[a].length >= 2 && close > closes[a][closes[a].length - 2] && me.r2 > -0.002)
          || (age >= 6 && close >= ps.entryPx * 1.006 && me.score >= 0.8)
          || (age >= 12 && gain > -0.015))) {
    const expNow = eNum > 0 ? Number((ps.qty * BigInt(Math.round(close))) / P) / eNum : 0;
    const rest = ps.legIntended - expNow;
    if (rest >= 0.20) {
      const d = doBuy(a, rest, E, "trend", 0);
      if (d.action === "buy") { ps.legTopped = true; return d; }
    } else {
      ps.legTopped = true;
    }
  }
  const exp = eNum > 0 ? Number((ps.qty * BigInt(Math.round(close))) / P) / eNum : 0;
  const legPending = ASSETS.some((x) => pos[x] && pos[x]!.legIntended > 0 && !pos[x]!.legTopped);
  let bbReserve = 0;
  for (const x of ASSETS) {
    const px2 = pos[x];
    if (x !== a && px2 && px2.bbIntended > 0 && !px2.bbTopped) {
      const expX = eNum > 0 ? Number((px2.qty * BigInt(Math.round(latest[x]))) / P) / eNum : 0;
      bbReserve += Math.max(0, px2.bbIntended - expX);
    }
  }
  if (s < 280 && exp < 0.90 && !legPending && !(ps.reclaim && age < 16 && gain < 0.03)) {
    if (ps.trimmed && s - ps.trimStep >= 3 && close <= ps.trimPx * 0.995 && stretch <= 0.005 && close < ps.peakPx * 0.985
        && me.score >= 1.0 && me.r4 >= 0 && me.r24 > 0.005 && sn && (sn.leader === a || s >= Math.max(PAR.endgame, 252))) {
      ps.trimmed = false;
      return doBuy(a, PAR.buybackFrac, E, "trend", 0, false, 0, 0, 0, 1, bbReserve);
    }
    // Strength buyback of a trim, but only off the highs: buying back
    // within 1% of the peak churns against the rollover exit.
    if (ps.trimmed && s - ps.trimStep >= 6 && s < Math.max(PAR.endgame, 252) && me.score >= 1.5 && me.r8 >= 0.02 && close <= ps.peakPx * 0.99 && sn && sn.leader === a) {
      ps.trimmed = false;
      return doBuy(a, 0.35, E, "trend", 0, false, 0, 0, 0, 0, bbReserve);
    }
    // Melt-up completion: deploy idle cash into the leader once the
    // melt-up is confirmed (gain, score, common-factor thrust), instead
    // of leaving 20% stranded below the minimum trade size.
    if (!ps.trimmed && age >= 2 && gain > 0.012 && exp < 0.90 && me.score >= 1.2 && me.r2 > 0 && sn && sn.avgR4 >= 0.003 && sn.leader === a) {
      return doBuy(a, 0.20, E, "trend", 0, false, 0, 0, 0, 0, bbReserve);
    }
    // Winner adds also require the asset itself still rising over
    // the last 2 bars: pyramiding on lagging basket momentum alone
    // buys local tops when the tape rolls over.
    if (!ps.trimmed && age >= 2 && gain > 0 && exp < PAR.winnerExp && me.score >= PAR.winnerScore && me.r2 > 0 && sn && sn.avgR4 >= 0.002
        && (sn.avgR24 >= 0.02 || gain > 0.015) && !(gain > 0.02 && me.r24 < 0.02)) {
      return doBuy(a, PAR.winnerAdd, E, "trend", 0, false, 0, 0, 0, 0, bbReserve);
    }
    if (gain > -0.025 && close < ps.peakPx * 0.985 && me.depth48 >= 0.006 && me.r2 > 0 && sn && sn.avgR48 > -0.02 && exp < 0.85) {
      return doBuy(a, exp < 0.60 ? 0.55 : 0.35, E, "trend", 0, false, 0, 0, 0, 0, bbReserve);
    }
    if (ps.pbArmed && gain > 0.01 && close < ps.peakPx * Math.min(PAR.pbDepth, 0.99) && close > me.emaS && me.r24 >= 0.01) {
      ps.pbArmed = false;
      // v34: an endgame pullback add is staged like a buyback (first
      // tranche now, remainder on the pullback turn), so only part of
      // the add marks through the dip that follows a vertical move.
      return doBuy(a, PAR.pbAdd, E, "trend", 0, false, 0, 0, 0, s >= 252 ? 1 : 0, bbReserve);
    }
  }
  return HOLD;
}

// Entries while flat in this asset.
function entries(a: string, s: number, close: number, me: Ind, sn: Snap | null, E: bigint, eNum: number, dd: number): Decision {
  if (pending[a]) return HOLD;
  if (s >= Math.max(PAR.noEntry, 268)) {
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
    let pendExp = 0;
    for (const x of ASSETS) { const pp = pending[x]; if (pp && pp.kind === "buy") pendExp += Number(pp.spend) / eNum; }
    const le = lastExit[a];
    if (s - lastEntry[a] < 6) return HOLD; // churn brake (see flat branch)
    const basketCool = le.gain > 0.08 ? PAR.coolWin : le.gain < 0 ? PAR.coolLoss : PAR.coolFlat;
    // Basket second leg: a strong common-factor move may fund a second
    // asset at fuller size under a higher exposure cap, so broad
    // mid-segment melt-ups are captured with more capital instead of an
    // underweight second leg.
    if (sn.full && sn.avgR4 >= 0.007 && sn.avgR12 >= 0.002 && sn.breadth >= 2 && sn.avgR24 >= 0.015
        && me.score >= PAR.basketScore && me.r8 >= PAR.basketR8 && expTotal + pendExp < PAR.basketCap
        && s - le.step >= basketCool && s < Math.max(PAR.endgame, 252)) {
      const intended = PAR.basketFrac * riskScale(s);
      if (s >= 240) return doBuy(a, intended * 0.55, E, "trend", 0, false, 0, 0, intended);
      return doBuy(a, intended, E, "trend", 0);
    }
    // Trim-funded second leg: after a trim, freed cash may fund a strong leg.
    const anyTrimmed = ASSETS.some((x) => pos[x] && pos[x]!.trimmed);
    if (anyTrimmed && sn.full && me.score >= 1.2 && me.r8 >= 0.025 && s < PAR.noEntry && expTotal < 0.60) {
      return doBuy(a, 0.35 * riskScale(s), E, "trend", 0);
    }
    if (anyTrimmed && sn.full && me.score >= 1.0 && me.r8 >= 0.018 && s < Math.max(PAR.endgame, 252) && expTotal + pendExp < 0.85) {
      return doBuy(a, PAR.leg2Frac * riskScale(s), E, "trend", 0);
    }
    // Qualified second leg but cash-bound: ask the concentrated holder to trim.
    if (sn.full && me.score >= PAR.divScore && me.r8 >= PAR.divR8 && me.r24 >= 0.03 && sn.avgR24 >= 0.02
        && s < Math.max(PAR.endgame, 252) && expTotal + pendExp >= 0.85) {
      divReq = { asset: a, step: s };
    }
    // The requester buys once the trim cash lands.
    if (divReq && divReq.asset === a && s - divReq.step <= 4 && expTotal + pendExp < 0.85 && me.score >= 0.7 && me.r8 >= 0.006) {
      divReq = null;
      const intended = PAR.leg2Frac * riskScale(s);
      if (s >= 240) return doBuy(a, intended * 0.55, E, "trend", 0, false, 0, 0, intended);
      return doBuy(a, intended, E, "trend", 0);
    }
    // Dip second position while another dip is held, exposure capped.
    const anyDip = ASSETS.some((x) => pos[x] && pos[x]!.mode === "dip");
    const arm2 = armed[a];
    if (anyDip && sn.full && expTotal < 0.80 && arm2.step >= 0 && s - arm2.step <= 8 && arm2.depth >= 0.018 && s >= dipCoolUntil) {
      const cs2 = closes[a];
      const paused2 = me.r2 > 0 && cs2.length >= 2 && cs2[cs2.length - 1] > cs2[cs2.length - 2];
      if (paused2 && (sn.breadth <= 1 || (sn.breadth === 2 && sn.avgR12 < 0)) && me.score > -1.0 && me.sig <= PAR.dipSigMax
          && sn.avgR48 > PAR.dipReg48 && sn.avgR12 > PAR.dipReg12 && sn.avgR24 > PAR.dipReg24 && me.r24 > PAR.dipR24Min) {
        return doBuy(a, 0.30 * riskScale(s), E, "dip", arm2.depth);
      }
    }
    return HOLD;
  }
  const le = lastExit[a];
  if (s - le.step < (le.gain > 0.08 ? PAR.coolWin : le.gain < 0 ? PAR.coolLoss : PAR.coolFlat)) return HOLD;
  const scale = riskScale(s);
  // Rotation entry: leadership just rotated away from another asset.
  if (sn.full && sn.leader === a && s - rotFlagStep <= 3 && rotFlagFrom !== a && me.score >= 0.7) {
    return doBuy(a, volSize(PAR.thrustBase, me.sig) * scale, E, "trend", 0);
  }
  // Churn brake: no fresh entry into the same asset within 6 steps of the
  // previous one, whatever the signal — rapid flip-flops only pay fees.
  if (s - lastEntry[a] < 6) return HOLD;
  // Trough-reclaim re-entry: a converted-dip position that was exited
  // (rollover/trail) and then dips back below its exit price into a
  // paused fall is re-entered at pullback-add size. This restores the
  // trough add the bot would have made had the position survived, which
  // is exactly what noisy tapes take away.
  if (lastExitDip[a] && s - le.step >= 3 && s - le.step <= 16 && le.gain >= 0
      && lastExitPx[a] > 0 && close <= lastExitPx[a] * 0.985 && me.depth48 >= 0.008
      && me.r2 > 0 && me.r4 > -0.002 && sn.avgR48 > -0.015 && sn.avgR24 > -0.015 && !softBlock) {
    // Managed as a dip: the tight entry-relative stop cuts a failed
    // reclaim quickly, and the conversion paths promote a real one.
    return doBuy(a, 0.40 * scale, E, "dip", me.depth48, true);
  }
  // Re-entry after a winning exit while the uptrend thrust persists.
  if (sn.full && s < Math.max(PAR.endgame, 252) - 16 && s - le.step > 0 && s - le.step <= 20 && le.gain > 0 && close > me.emaS
      && sn.avgR24 >= 0.012 && me.r24 >= 0.01 && sn.avgR4 >= 0.007 && sn.avgR12 >= 0.002 && sn.breadth >= 2) {
    return doBuy(a, volSize(70, me.sig) * scale, E, "trend", 0);
  }
  // Thrust basket entry: with cash available, any asset with its own strong
  // thrust may enter, not only the leader.
  const thrust = sn.full && sn.avgR4 >= PAR.thrustAvg4 && sn.avgR12 >= PAR.thrustAvg12 && sn.breadth >= 2;
  if (thrust && sn.avgR24 >= 0.02 && me.score >= PAR.basketScore && me.r8 >= PAR.basketR8) {
    if (!(softBlock && me.score < 1.5)) {
      const intended = PAR.tbFrac * scale;
      if (s >= 240) return doBuy(a, intended * 0.55, E, "trend", 0, false, 0, 0, intended);
      return doBuy(a, intended, E, "trend", 0);
    }
  }
  // Thrust entry: common-factor move, leader only, confirmed regime.
  if (sn.leader === a && thrust && sn.avgR24 >= 0.012 && me.er32 >= 0.30 && me.r8 >= PAR.thrustR8 && me.score >= PAR.thrustScore) {
    if (!(softBlock && me.score < 1.5)) return doBuy(a, volSize(PAR.thrustBase, me.sig) * scale, E, "trend", 0);
  }
  // Early trend birth: fast EMA above slow, efficient fresh momentum, leader.
  if (sn.full && sn.leader === a && me.emaF > me.emaS && close > me.emaF
      && me.r12 >= PAR.birthR12 && me.r8 >= PAR.birthR8 && me.r24 >= PAR.birthR24
      && me.er32 >= PAR.birthEr && sn.avgR12 > 0 && sn.avgR24 >= PAR.birthAvg24
      && me.score >= PAR.birthScore && !softBlock) {
    return doBuy(a, volSize(PAR.birthBase, me.sig) * scale, E, "trend", 0);
  }
  // Grind entry: steady leader trend without a thrust bar. The 12-bar
  // return must still be non-negative: a 24-bar gain with a flat or
  // falling last 12 bars is a stalled trend, and entering it buys the
  // chop that follows. The efficiency floor is 0.36: the grind is the
  // weakest-signal trend entry, and a path that wandered to its gain
  // is chop, not a trend worth buying.
  if (sn.full && sn.leader === a && me.r24 >= PAR.grindR24 && sn.avgR24 >= PAR.grindAvg24
      && me.er32 >= PAR.grindEr && me.emaF > me.emaS && me.r12 >= 0 && !softBlock) {
    return doBuy(a, volSize(PAR.grindBase, me.sig) * scale, E, "trend", 0);
  }
  // Deep-dip entry: armed depth, fall paused, price still at/below its slow
  // mean, no freefall regime.
  const arm = armed[a];
  if (arm.step >= 0 && s - arm.step <= 8 && s >= dipCoolUntil && arm.depth >= PAR.dipMinDepth) {
    const cs = closes[a];
    // In a clean washout (no asset with a positive 4-bar return) the
    // pause may be a touch weaker: the first uptick after a broad fall
    // is information enough, and waiting for a positive 2-bar return
    // only pays a higher fill. With any breadth present the strict
    // pause applies, so a single asset's noisy uptick cannot enter.
    const paused = (sn.breadth === 0 ? me.r2 > -0.0035 : me.r2 > 0) && me.r4 > (sn.breadth === 0 ? PAR.dipPauseR4 : -0.004) && cs.length >= 2 && cs[cs.length - 1] > cs[cs.length - 2];
    // Capital goes to the deepest dip in vol units: if another armed
    // asset's depth/sig beats this one's, this dip waits (line order
    // must not decide which dip gets the cash).
    const myZ = arm.depth / Math.max(me.sig, 0.0012);
    const bestOtherZ = Math.max(...ASSETS.filter((x) => x !== a).map((x) => {
      const ax = armed[x];
      const ix = sn.inds[x];
      return ax.step >= 0 && s - ax.step <= 8 && ax.depth >= PAR.dipMinDepth && ix ? ax.depth / Math.max(ix.sig, 0.0012) : 0;
    }));
    // The score floor is -1.5, not -1.0: a decelerating fall at a depth
    // extreme (score around -1.3, pause confirmed) is the entry the
    // depth arm exists for; -1.0 only pays a higher fill one step later.
    // The 12-bar return must also have paused (above -2%): a 2-bar
    // uptick inside a still-steep 12-bar fall is a falling knife.
    if (paused && myZ >= bestOtherZ && me.r12 > -0.02 && close <= me.emaS * 1.002 && sn.breadth <= 1 && me.score > -1.5 && me.sig <= PAR.dipSigMax
        && sn.avgR48 > PAR.dipReg48 && sn.avgR12 > PAR.dipReg12 && sn.avgR24 > PAR.dipReg24 && me.r24 > PAR.dipR24Min
        && (sn.full || (arm.depth >= 0.014 && sn.avgR12 <= -0.005))) {
      if (!(softBlock && arm.depth < 0.015)) {
        let base: number;
        if (arm.depth >= 0.03) base = 40;
        else if (arm.depth >= 0.022 && sn.avgR48 > -0.006) base = PAR.dipBase3;
        else if (arm.depth >= 0.014 && me.sig <= 0.0035) base = PAR.dipBase3;
        else if (arm.depth >= 0.014) base = PAR.dipBase2;
        else base = PAR.dipBase1;
        const vf = Math.max(PAR.dipVfFloor, Math.min(1.0, Math.sqrt(PAR.volRef / Math.max(me.sig, 0.0012))));
        const intended = (base / 100) * scale * vf;
        // v26 momentum-turned staging: a dip entry whose momentum score
        // has already turned positive is buying a relief bounce inside
        // the dip rather than the capitulation itself; those entries
        // are the ones that roll over into a second leg down. Stage
        // them (first tranche now, remainder on strength confirmation)
        // so only the first tranche carries the rollover excursion.
        // Entries with the score still deeply negative buy the fall
        // itself and keep full size.
        if (me.score > -0.2) return doBuy(a, intended * 0.55, E, "dip", arm.depth, false, intended, close);
        return doBuy(a, intended, E, "dip", arm.depth);
      }
    }
  }
  return HOLD;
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
  // Arm deep dips; keep the arm alive while the asset stays below its mean.
  if (me.depth48 >= PAR.armD48 || me.depth32 >= Math.max(PAR.armD32, PAR.armSig * me.sig)) {
    const d = Math.max(me.depth48, me.depth32);
    const prev = armed[a];
    armed[a] = { step: s, depth: s - prev.step <= 8 ? Math.max(prev.depth, d) : d };
  } else if (me.depth48 >= PAR.armKeep) {
    const prev = armed[a];
    if (s - prev.step <= 8) armed[a] = { step: s, depth: Math.max(prev.depth, me.depth48) };
  }
  const ps = pos[a];
  if (ps) return manage(a, s, close, me, snap, E, eNum, dd, ps);
  return entries(a, s, close, me, snap, E, eNum, dd);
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
