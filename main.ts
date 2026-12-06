// BTC Ledger v8 — concentrated trend rotation bot (ETH/SOL/RAY vs BTC).
// Protocol: one JSON candle line in on stdin -> one JSON decision line out on stdout.
// Score = final BTC * (1 - worst drawdown). Fees 0.3%, trades 20..100% of holdings,
// fills at next candle open. This file is built in steps; step 1 is the I/O shell
// plus an exact mirror of the ledger (balances, pending fills, equity, drawdown)
// and the indicator store. Decisions are holds until the strategy lands in step 2.
import { createInterface } from "node:readline";

const UNIV: string[] = ["ETH", "SOL", "RAY"];
const STEP_MS = 900000;

interface Candle { asset: string; t: number; o: number; h: number; l: number; c: number; }

interface Pending { asset: string; side: string; spend: number; qty: number; step: number; tier: string; }

// ---- strategy parameters (tuned on the practice window; see STRATEGY.md) ----
const PAR = {
  ema_f: 12, ema_s: 58, m1: 12, m2: 100, w1: 0.7403113499330852, w2: 0.7856107286767636, vol_n: 32,
  don_n: 49, don_bonus: 0.5, warmup: 52,
  thrust8: 0.012857195441731693, a_ret1: 0.0074443129123788945, a_score: 1.0999390964552946, a_ret2: -0.005184230075576673,
  a2_ret96: 0.026079434521240882, a2_ret1: 0.02275108968825431, a2_score: 1.359322130299483, a2_w: 0.25688045885991917, a2_promote_profit: 0.021755583139551688, a2_fade_peak: 0.008,
  p_ret96: 0.030818906654975848, p_dip4: 0.007299452535329782, p_ret1: 0.0, p_score: 0.4351136759776601,
  b_ret2: 0.047719950260809135, b_ret1: 0.01444576215884537, b_score: 2.1193605819298202, b_slope: 0.003645636907689086, b_ext_max: 0.010349877940699507, b_ret4_max: 0.006859654477642462, b_ret96: 0.037018697355206, b_scale_profit: 0.011460121667578625,
  d_ret2: -0.032131219609970584, d_ret4: 0.005836076160541236,
  d_ret8_min: 0.002, d_ret96_min: -0.06, d_slope_min: -0.015, d_loss_cooldown: 24,
  d_hard_stop: 0.005, d_dd_block: 0.010416370728407032, d_deep96: -0.045, d_deep_w: 0.25, d_shallow96: -0.015, d_shallow_w: 0.55,
  full_w: 1.0, probe_entry_w: 0.7943719289783024, probe_w: 0.418444946243467, second_w: 0.18534315753819744, max_assets: 5,
  first_frac: 0.7313811534379708, band: 0.1534223413141942, add_cd: 1, add_pct: 21, add_min_profit: -0.004,
  trail_k: 2.1750713597673705, trail_max: 0.019191166463865546, trail_protect: 0.016176945580547438, protect_at: 0.03894471922916341,
  hard_stop: 0.016817755152760565, hard_stop_b: 0.009306804617411795, dead_ret: -0.005631052064660083, fade_ret: -0.0006571656822655534, fade_ret8: -0.003859264558693863,
  stale_n: 52, stale_profit: 0.003, stale_d: 32,
  rot_gap: 0.02798296264359492, rot_fade8: 0.0036702216151001314, rot_fade16: 0.0, rot_min_hold: 6,
  ext_profit: 0.047068191189133295, ext_thresh: 0.03728864291586495, ext_ret4: 0.020054653314873945, ext_frac: 0.98, ext_cd_n: 16, ext_min_held: 12,
  late_ext_from: 20, late_ext_profit: 0.035, late_ext_thresh: 0.032, late_ext_ret4: 0.008, late_ext_frac: 0.6563428519249191,
  lateext_cd_n: 8, lateext_add_block: 8,
  dip_trend: 0.026164293619670577, dip_drop: 0.005026611213284611,
  brake_dd: 0.026995541108768714, brake_cooldown: 12, cooldown: 4,
  late_from: 28, trail_late: 0.035666020529282354, no_entry_tail: 16, late_add_from: 28,
};
const NSTEPS = 288;

// ---- market history, indexed by step (forward-filled across gaps) ----
const closes: Record<string, number[]> = { ETH: [], SOL: [], RAY: [] };
const opens: Record<string, number[]> = { ETH: [], SOL: [], RAY: [] };
const emaF: Record<string, number[]> = { ETH: [], SOL: [], RAY: [] };
const emaS: Record<string, number[]> = { ETH: [], SOL: [], RAY: [] };
const vols: Record<string, number[]> = { ETH: [], SOL: [], RAY: [] };
const donhi: Record<string, number[]> = { ETH: [], SOL: [], RAY: [] };
let t0 = -1;
let curStep = -1;

// ---- ledger mirror (floats in BTC units; the engine itself is exact) ----
let btc = 1.0;
const qty: Record<string, number> = { ETH: 0, SOL: 0, RAY: 0 };
const latest: Record<string, number> = {};
let pending: Pending[] = [];
const entryPx: Record<string, number> = {};
const peakPx: Record<string, number> = {};
const entryStep: Record<string, number> = {};
const tierHeld: Record<string, string> = {};
const lastAdd: Record<string, number> = {};
const extCd: Record<string, number> = {};
const cooldown: Record<string, number> = { ETH: -99, SOL: -99, RAY: -99 };
const dCooldown: Record<string, number> = { ETH: -99, SOL: -99, RAY: -99 };
let peakEq = 1.0;
let brakeUntil = -99;
let lastLateext = -99;
const prevRank: Record<string, number> = { ETH: 9, SOL: 9, RAY: 9 };

function equity(): number {
  let e = btc;
  for (const a of UNIV) {
    if (qty[a] > 0 && latest[a] !== undefined) e += qty[a] * latest[a];
  }
  return e;
}

function applyFillFor(a: string, k: number, op: number): void {
  const rest: Pending[] = [];
  for (const pd of pending) {
    if (pd.asset !== a) { rest.push(pd); continue; }
    if (k !== pd.step + 1) continue; // no candle at next step -> engine rejects (no_candle)
    if (pd.side === "buy") {
      const spend = pd.spend;
      const q = spend * 0.997 / op;
      btc -= spend;
      if (qty[a] <= 1e-12) {
        entryPx[a] = op; peakPx[a] = op; entryStep[a] = k;
        tierHeld[a] = pd.tier; lastAdd[a] = k;
      } else {
        entryPx[a] = (entryPx[a] * qty[a] + op * q) / (qty[a] + q);
      }
      qty[a] += q;
    } else {
      const q = pd.qty;
      const proceeds = q * op * 0.997;
      qty[a] -= q; btc += proceeds;
      if (qty[a] <= 1e-12) {
        qty[a] = 0;
        if (tierHeld[a] === "D" && entryPx[a] !== undefined && op < entryPx[a]) dCooldown[a] = k + PAR.d_loss_cooldown;
        delete entryPx[a]; delete peakPx[a]; delete entryStep[a]; delete tierHeld[a];
        cooldown[a] = k;
      }
    }
  }
  pending = rest;
}

function recordSell(a: string, k: number, pct: number, eq: number): void {
  const want = eq * pct / 100;
  let q = want / latest[a];
  let pendq = 0;
  for (const x of pending) if (x.side === "sell" && x.asset === a) pendq += x.qty;
  const avail = qty[a] - pendq;
  if (q >= avail) q = avail;
  if (q > 0) pending.push({ asset: a, side: "sell", spend: 0, qty: q, step: k, tier: "" });
}

function sizePct(spendWant: number, eq: number, free: number): number {
  if (eq <= 0) return 0;
  let pct = Math.floor(100 * spendWant / eq);
  if (pct < 20) return free >= eq * 0.2 ? 20 : 0;
  pct = Math.min(100, pct);
  if (eq * pct / 100 > free) {
    pct = Math.floor(100 * free / eq);
    if (pct < 20) return 0;
  }
  const leftover = free - eq * pct / 100;
  if (leftover > 0.05 * eq && leftover < 0.20 * eq) {
    const pct2 = Math.floor(100 * (free - 0.20 * eq) / eq);
    if (pct2 >= 20) pct = pct2;
    else {
      const pct3 = Math.floor(100 * (free - 0.02 * eq) / eq);
      if (pct3 >= 20) pct = Math.min(100, pct3);
    }
  }
  return pct;
}

function ret(a: string, k: number, n: number): number {
  if (k - n < 0) return 0;
  const c0 = closes[a][k - n];
  if (!c0) return 0;
  return closes[a][k] / c0 - 1;
}

function pushCandle(cd: Candle): number {
  if (t0 < 0) t0 = cd.t - 0;
  const k = Math.round((cd.t - t0) / STEP_MS);
  // forward-fill any skipped steps for every asset so index math stays aligned
  for (const a of UNIV) {
    while (closes[a].length <= k) {
      const i = closes[a].length;
      const prev = i > 0 ? closes[a][i - 1] : cd.c;
      closes[a].push(prev); opens[a].push(prev);
      emaF[a].push(i > 0 ? emaF[a][i - 1] : prev);
      emaS[a].push(i > 0 ? emaS[a][i - 1] : prev);
    }
  }
  closes[cd.asset][k] = cd.c;
  opens[cd.asset][k] = cd.o;
  // EMA update for this asset's real candle
  const a = cd.asset;
  const kf = 2 / (PAR.ema_f + 1), ks = 2 / (PAR.ema_s + 1);
  if (k === 0) { emaF[a][k] = cd.c; emaS[a][k] = cd.c; }
  else {
    emaF[a][k] = emaF[a][k - 1] + kf * (cd.c - emaF[a][k - 1]);
    emaS[a][k] = emaS[a][k - 1] + ks * (cd.c - emaS[a][k - 1]);
  }
  curStep = Math.max(curStep, k);
  return k;
}

function volAt(a: string, k: number): number {
  if (k < 1) return 0.003;
  const lo = Math.max(1, k - PAR.vol_n + 1);
  let s = 0, n = 0;
  for (let i = lo; i <= k; i++) {
    const c0 = closes[a][i - 1], c1 = closes[a][i];
    if (c0 > 0 && c1 > 0) { s += Math.abs(Math.log(c1 / c0)); n++; }
  }
  return Math.max(0.0008, n > 0 ? s / n : 0.003);
}

function donHiAt(a: string, k: number): number {
  const dn = PAR.don_n;
  if (k < dn) return Infinity;
  let m = -Infinity;
  for (let i = k - dn; i < k; i++) m = Math.max(m, closes[a][i]);
  return m;
}

function scoreAt(a: string, k: number): number {
  const v = volAt(a, k);
  let s = PAR.w1 * ret(a, k, PAR.m1) / (v * Math.sqrt(PAR.m1)) + PAR.w2 * ret(a, k, PAR.m2) / (v * Math.sqrt(PAR.m2));
  if (closes[a][k] > donHiAt(a, k)) s += PAR.don_bonus;
  return s;
}

function rankScore(a: string, k: number): number {
  return ret(a, k, 24) + 0.4 * ret(a, k, 48) + 0.3 * ret(a, k, 8);
}

function availK(b: string, a: string, k: number): number {
  return UNIV.indexOf(b) <= UNIV.indexOf(a) ? k : k - 1;
}

function thrust(a: string, k: number): number {
  let cnt = 0;
  for (const b of UNIV) {
    const kb = availK(b, a, k);
    if (kb >= 8 && ret(b, kb, 8) > PAR.thrust8) cnt++;
  }
  return cnt;
}

function baseOk(a: string, k: number): boolean {
  if (k < PAR.warmup) return false;
  const c = closes[a][k];
  if (c <= emaS[a][k]) return false;
  if (emaF[a][k] <= emaS[a][k]) return false;
  if (emaS[a][k] <= emaS[a][k - 8]) return false;
  return true;
}

function tierOf(a: string, k: number): string {
  if (k < PAR.warmup) return "";
  const s = scoreAt(a, k);
  // Tier D: capitulation dip with reversal confirmation
  let stab = 0;
  for (const b of UNIV) {
    const kb = availK(b, a, k);
    if (kb >= 4 && ret(b, kb, 4) > 0.003) stab++;
  }
  let cap = 0;
  if (k >= 48) {
    cap = Infinity;
    for (let kk = Math.max(48, k - 8); kk <= k; kk++) cap = Math.min(cap, ret(a, kk, 48));
    if (k >= 96) for (let kk = Math.max(96, k - 8); kk <= k; kk++) cap = Math.min(cap, ret(a, kk, 96));
  }
  if (cap < PAR.d_ret2 && closes[a][k] < emaS[a][k] * 1.002 && ret(a, k, 4) > PAR.d_ret4 && ret(a, k, 8) > PAR.d_ret8_min && stab >= 2 && ret(a, k, 96) > PAR.d_ret96_min && (k < 24 || emaS[a][k] / emaS[a][k - 24] - 1 > PAR.d_slope_min) && k >= dCooldown[a]) return "D";
  if (!baseOk(a, k)) return "";
  if (thrust(a, k) >= 2 && ret(a, k, PAR.m1) > PAR.a_ret1 && s > PAR.a_score && ret(a, k, PAR.m2) > PAR.a_ret2) return "A";
  if (ret(a, k, 96) > PAR.p_ret96 && ret(a, k, 4) < -PAR.p_dip4 && ret(a, k, PAR.m1) > PAR.p_ret1 && s > PAR.p_score) return "P";
  if (ret(a, k, 96) > PAR.a2_ret96 && ret(a, k, PAR.m1) > PAR.a2_ret1 && s > PAR.a2_score) return "A2";
  const ext = closes[a][k] / emaF[a][k] - 1;
  if ((ret(a, k, PAR.m2) > PAR.b_ret2 || ret(a, k, 96) > PAR.b_ret96) && ret(a, k, PAR.m1) > PAR.b_ret1 && s > PAR.b_score && (emaS[a][k] / emaS[a][k - 8] - 1) > PAR.b_slope && ext < PAR.b_ext_max && ret(a, k, 4) < PAR.b_ret4_max) return "B";
  return "";
}

function decide(cd: Candle): string {
  const k = pushCandle(cd);
  const a = cd.asset;
  if (k > 0) applyFillFor(a, k, cd.o);
  latest[a] = cd.c;
  const eq = equity();
  if (eq > peakEq) peakEq = eq;
  const ddNow = peakEq > 0 ? 1 - eq / peakEq : 0;
  let pendBuy = 0;
  for (const x of pending) if (x.side === "buy") pendBuy += x.spend;
  const freeBtc = btc - pendBuy;
  const late = k >= NSTEPS - PAR.late_from;
  const tiers: Record<string, string> = {};
  const rs: Record<string, number> = {};
  for (const b of UNIV) {
    const kb = availK(b, a, k);
    tiers[b] = kb >= 0 ? tierOf(b, kb) : "";
    rs[b] = kb >= 0 ? rankScore(b, kb) : -9;
  }
  const myTier = tiers[a];
  const held: string[] = UNIV.filter((b) => qty[b] > 0);
  if (qty[a] > 0) {
    return heldDecision(a, k, eq, ddNow, freeBtc, late, tiers, rs, myTier);
  }
  // ---- entries: concentrated, best candidate only (D probes may coexist) ----
  if (k >= NSTEPS - PAR.no_entry_tail) return JSON.stringify({ action: "hold" });
  if (k > NSTEPS - PAR.late_add_from && !(myTier === "P" || ret(a, k, 4) < 0)) return JSON.stringify({ action: "hold" });
  if (late && !(myTier === "A" || myTier === "P") ) return JSON.stringify({ action: "hold" });
  if (late && !(ret(a, k, PAR.m1) > 0.02 && ret(a, k, 4) < 0.005)) return JSON.stringify({ action: "hold" });
  if (k < brakeUntil) return JSON.stringify({ action: "hold" });
  let cd_ = PAR.cooldown;
  if (ret(a, k, 96) > 0.03) cd_ = Math.min(cd_, 1);
  else if (ret(a, k, 96) > 0.02) cd_ = Math.min(cd_, 2);
  if (k - cooldown[a] < cd_) return JSON.stringify({ action: "hold" });
  if (!myTier) return JSON.stringify({ action: "hold" });
  if (held.length >= PAR.max_assets) return JSON.stringify({ action: "hold" });
  const aCands = UNIV.filter((b) => (tiers[b] === "A" || tiers[b] === "A2") && qty[b] <= 0);
  if (aCands.length > 0) {
    let best = aCands[0];
    for (const b of aCands) if (rs[b] > rs[best]) best = b;
    if (a !== best) return JSON.stringify({ action: "hold" });
    if (myTier !== "A" && myTier !== "A2") return JSON.stringify({ action: "hold" });
  } else if (myTier !== "D") {
    const pCands = UNIV.filter((b) => (tiers[b] === "B" || tiers[b] === "D" || tiers[b] === "P") && qty[b] <= 0);
    if (pCands.length === 0) return JSON.stringify({ action: "hold" });
    let best = pCands[0];
    for (const b of pCands) if (rs[b] > rs[best]) best = b;
    if (a !== best) return JSON.stringify({ action: "hold" });
  }
  if (myTier === "D" && ddNow > PAR.d_dd_block) return JSON.stringify({ action: "hold" });
  let target: number, ff: number;
  if (myTier === "A") { target = PAR.full_w; ff = PAR.first_frac; }
  else if (myTier === "A2") { target = PAR.a2_w; ff = PAR.first_frac; }
  else { target = PAR.probe_entry_w; ff = 1.0; }
  if (myTier === "D" && ret(a, k, 96) < PAR.d_deep96) target = Math.min(target, PAR.d_deep_w);
  if (myTier === "D" && ret(a, k, 96) > PAR.d_shallow96) target = Math.min(target, PAR.d_shallow_w);
  if (held.length >= 1) target = Math.min(target, PAR.second_w);
  let spend = Math.min(eq * target, freeBtc) * ff;
  if (spend < eq * 0.2 && freeBtc >= eq * 0.2) spend = eq * 0.2;
  const pct = sizePct(spend, eq, freeBtc);
  if (pct < 20) return JSON.stringify({ action: "hold" });
  pending.push({ asset: a, side: "buy", spend: eq * pct / 100, qty: 0, step: k, tier: myTier });
  return JSON.stringify({ action: "buy", pct });
}

function heldDecision(a: string, k: number, eq: number, ddNow: number, freeBtc: number, late: boolean, tiers: Record<string, string>, rs: Record<string, number>, myTier: string): string {
  const cc = closes[a][k];
  if (cc > (peakPx[a] ?? cc)) peakPx[a] = cc;
  const entry = entryPx[a] ?? cc;
  const peak = peakPx[a] ?? cc;
  const profit = cc / entry - 1;
  const heldN = k - (entryStep[a] ?? k);
  let tg = tierHeld[a] ?? "A";
  if ((tg === "D" || tg === "P") && ret(a, k, PAR.m1) > 0.015) { tierHeld[a] = "A"; tg = "A"; }
  if (tg === "B" && profit > PAR.b_scale_profit) { tierHeld[a] = "A"; tg = "A"; }
  if (tg === "A2" && (thrust(a, k) >= 2 || profit > PAR.a2_promote_profit)) { tierHeld[a] = "A"; tg = "A"; }
  const hs = tg === "A" ? PAR.hard_stop : (tg === "D" ? PAR.d_hard_stop : PAR.hard_stop_b);
  const posW = eq > 0 ? qty[a] * latest[a] / eq : 0;
  let why = "";
  if (profit > PAR.protect_at) {
    let tr = Math.max(PAR.trail_protect, Math.min(PAR.trail_max, PAR.trail_k * volAt(a, k)));
    if (late) tr = Math.max(tr, PAR.trail_late);
    if (cc <= peak * (1 - tr)) why = "protect";
  }
  if (!why && cc <= entry * (1 - hs)) why = "hard";
  if (!why && !late && tg !== "D" && cc < emaS[a][k] && ret(a, k, PAR.m1) < PAR.dead_ret) why = "trend";
  if (!why && !late && tg === "A" && cc < emaF[a][k] && ret(a, k, PAR.m1) < PAR.fade_ret && ret(a, k, 8) < PAR.fade_ret8) why = "fade";
  if (!why && !late && tg === "A2" && peak / entry - 1 > PAR.a2_fade_peak && cc < emaF[a][k] && ret(a, k, 8) < 0) why = "a2fade";
  if (!why && tg === "D" && heldN >= PAR.stale_d && profit < 0) why = "staleD";
  if (!why && heldN >= PAR.stale_n && profit < PAR.stale_profit && !myTier) why = "stale";
  if (!why && ddNow > PAR.brake_dd && heldN >= 8 && profit < 0) why = "brake";
  if (!why) {
    for (const b of UNIV) {
      if (b === a || qty[b] > 0) continue;
      if ((tiers[b] === "A" || tiers[b] === "A2") && rs[b] > rs[a] + PAR.rot_gap && ret(a, k, 8) < PAR.rot_fade8 && ret(a, k, PAR.m1) < PAR.rot_fade16 && heldN >= PAR.rot_min_hold) { why = "rotate"; break; }
    }
  }
  if (why) {
    if (why === "brake") brakeUntil = k + PAR.brake_cooldown;
    recordSell(a, k, 100, eq);
    return JSON.stringify({ action: "sell", pct: 100 });
  }
  // late extension trim vs slow EMA
  if (tg === "A" && k >= NSTEPS - PAR.late_ext_from && profit > PAR.late_ext_profit && cc / emaS[a][k] - 1 > PAR.late_ext_thresh && ret(a, k, 4) > PAR.late_ext_ret4 && posW > 0.35 && k - (extCd[a] ?? -99) >= PAR.lateext_cd_n) {
    let pct = Math.round(100 * posW * PAR.late_ext_frac);
    pct = Math.max(20, Math.min(100, pct));
    recordSell(a, k, pct, eq);
    extCd[a] = k;
    lastLateext = k;
    return JSON.stringify({ action: "sell", pct });
  }
  // extension trim into vertical strength
  const extNow = cc / emaF[a][k] - 1;
  if (tg === "A" && profit > PAR.ext_profit && heldN >= PAR.ext_min_held && extNow > PAR.ext_thresh && ret(a, k, 4) > PAR.ext_ret4 && posW > 0.5 && k - (extCd[a] ?? -99) >= PAR.ext_cd_n) {
    let pct = Math.round(100 * posW * PAR.ext_frac);
    pct = Math.max(20, Math.min(100, pct));
    recordSell(a, k, pct, eq);
    extCd[a] = k;
    return JSON.stringify({ action: "sell", pct });
  }
  // scale toward full size
  let target: number;
  if (tg === "A") target = PAR.full_w;
  else if (tg === "A2") target = PAR.a2_w;
  else target = profit > 0 ? PAR.probe_w : posW;
  const lateAddOk = (k <= NSTEPS - PAR.late_add_from || ret(a, k, 4) < -0.008) && k - lastLateext >= PAR.lateext_add_block;
  if (posW < target - PAR.band && freeBtc >= 0.2 * eq && k - (lastAdd[a] ?? -99) >= PAR.add_cd && profit > PAR.add_min_profit && lateAddOk && k - (extCd[a] ?? -99) >= PAR.ext_cd_n) {
    let want = eq * (target - posW);
    for (const b of UNIV) {
      if (b !== a && qty[b] <= 0 && (tiers[b] === "A" || tiers[b] === "A2" || tiers[b] === "P")) {
        want = Math.min(want, Math.max(0, freeBtc - 0.20 * eq));
        break;
      }
    }
    const pct = sizePct(want, eq, freeBtc);
    if (pct >= 20) {
      pending.push({ asset: a, side: "buy", spend: eq * pct / 100, qty: 0, step: k, tier: "" });
      lastAdd[a] = k;
      return JSON.stringify({ action: "buy", pct });
    }
  }
  // dip add in strong trend
  if (tg === "A" && ret(a, k, 96) > PAR.dip_trend && ret(a, k, 4) < -PAR.dip_drop && cc > emaS[a][k] && profit > -0.002 && freeBtc >= 0.2 * eq && posW < PAR.full_w + 0.05) {
    const pct = sizePct(eq * PAR.add_pct / 100, eq, freeBtc);
    if (pct >= 20) {
      pending.push({ asset: a, side: "buy", spend: eq * pct / 100, qty: 0, step: k, tier: "" });
      lastAdd[a] = k;
      return JSON.stringify({ action: "buy", pct });
    }
  }
  return JSON.stringify({ action: "hold" });
}

const rl = createInterface({ input: process.stdin, terminal: false });
rl.on("line", (line: string) => {
  const s = line.trim();
  if (!s) return;
  let cd: Candle;
  try {
    const j = JSON.parse(s);
    cd = { asset: j.asset, t: j.t, o: Number(j.open) / 1e12, h: Number(j.high) / 1e12, l: Number(j.low) / 1e12, c: Number(j.close) / 1e12 };
  } catch {
    process.stdout.write(JSON.stringify({ action: "hold" }) + "\n");
    return;
  }
  process.stdout.write(decide(cd) + "\n");
});
