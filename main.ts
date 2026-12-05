// BTC Ledger bot v7 — selective long-only trading of ETH/SOL/RAY against BTC.
//
// Protocol: one JSON candle per line on stdin (agent-fun/btc-ledger/v1), exactly one
// JSON decision per line on stdout, exit at end of input. Prices arrive as integer
// strings in pBTC per whole unit. The score is final BTC times one minus the worst
// drawdown over 288 fifteen-minute steps, every fill pays 0.3% and every order is at
// least 20% of holdings, so the design pays for conviction and charges for churn:
// most candles are answered with hold.
//
// Three sleeves share one risk shell (see STRATEGY.md for the full rationale):
//   * Ignition — cross-asset thrust (average 1h/3h returns with breadth) opens
//     staged entries toward volatility-scaled target weights that concentrate on
//     the leader. Weaker thrust only probes at the 20% minimum.
//   * Dip — in a bounded range regime, a fall well below the 48-candle mean arms a
//     mean-reversion entry that waits for the fall to pause, sizes up with depth,
//     and either harvests the bounce or converts into a trend position.
//   * Trend — a steady, efficient grind enters without a thrust bar.
// The shell adds shock and trailing exits, graduated profit protection, fast-fail
// and stall cuts, two drawdown breakers, a losing-streak pause, volatility-scaled
// sizing, an end-of-window hold with a one-shot trim of stretched winners, and a
// late fallback probe so the run always records at least one filled trade.
//
// Internally the bot mirrors the ledger exactly (next-open fills, fee, percent
// sizing, cash reserved by pending buys) with BigInt money math; indicators use
// doubles. No randomness, no clock, no network, no imports: identical input gives
// identical decisions. Any internal surprise degrades to hold for that line.

const UNIT = 10n ** 12n;
const STEP_MS = 900_000;
const STEPS_TOTAL = 288;

function markValue(qty: bigint, px: bigint): bigint {
  return (qty * px) / UNIT;
}
function netOfFee(x: bigint): bigint {
  return (x * 9970n) / 10000n;
}
function floorDivPos(a: bigint, b: bigint): bigint {
  const q = a / b;
  return a % b !== 0n && a < 0n !== b < 0n ? q - 1n : q;
}
// Banker's rounding (half to even), matching the reference sizing arithmetic.
function roundHalfEven(x: number): number {
  const lo = Math.floor(x);
  const frac = x - lo;
  if (frac > 0.5) return lo + 1;
  if (frac < 0.5) return lo;
  return lo % 2 === 0 ? lo : lo + 1;
}

// Tunable constants. Values sit on broad plateaus (see STRATEGY.md validation).
const CFG = {
  warmupBars: 20,
  weakR4: 0.008, weakR12: 0.003, breadthMin: 2, ignScoreMin: 0.8,
  strongR4: 0.010, strongR12: 0.004,
  ownThrustR4: 0.015, ownThrustAvg4: 0.003,
  trendScoreMin: 2.0, trendR12Min: 0.008, trendErMin: 0.45, trendAvg12Min: 0.004, trendPersist: 2,
  softCut: 0.1, leaderBoost: 2.2, addCapPct: 40,
  expoIgnition: 0.99, expoTrend: 0.75, assetCap: 0.65,
  erAvgGate: 0.28, minTargetW: 0.18,
  stageIgnition: 0.30, stageTrend: 0.25, stageReclaim: 0.30,
  dipArmMult: 2.2, dipTakeProfit: 0.026, dipMeanTouch: 0.014, dipMaxAge: 24,
  dipStopFloor: 0.013, dipStopCap: 0.016, dipScoreFloor: -1.6,
  dipBudget: 0.80, dipExpoCap: 0.65,
  volRef: 0.0032, volTarget: 0.0032,
  trailMult: 3.5, trailLo: 0.017, trailHi: 0.026,
  protectGain: 0.07, protectTrail: 0.015,
  hardStop: 0.025, shock1Bar: -0.018, shock2Bar: -0.026, shockFullBar: -0.032,
  rollGainMin: 0.012, rollScoreMax: 0.65, rollR12Max: 0.016,
  timeStopAge: 48,
  softBreaker: 0.022, hardBreaker: 0.030, breakerCoolSteps: 32,
  streakCoolSteps: 24, streakLimit: 2,
  coolSteps: 3, coolAfterLoss: 6,
  lastEntryStep: 274, holdFromStep: 262,
  lateFromStep: 268, lateStretch: 0.012, lateGainMin: 0.05, lateTrimShare: 0.5,
  fallbackFrom: 250, fallbackHard: 272,
};

type Decision = { action: 'hold' } | { action: 'buy' | 'sell'; pct: number };
const HOLD_DECISION: Decision = { action: 'hold' };

interface PendingOrder {
  side: 'buy' | 'sell';
  amount: bigint;
  decidedAt: number;
}

interface AssetBook {
  hist: number[];
  emaFast: number | null;
  emaSlow: number | null;
  units: bigint;
  lastPx: bigint;
  pending: PendingOrder | null;
  bornStep: number;
  basisPx: number;
  peakPx: number;
  addCount: number;
  lastAddStep: number;
  trendRun: number;
  coolUntil: number;
  isProbe: boolean;
  sleeve: string;
  negRun: number;
  halved: boolean;
  halvedAt: number;
  rollRun: number;
  stoppedOut: boolean;
  dipArmedUntil: number;
  dipArmedDepth: number;
  wasConverted: boolean;
  lateTrimmed: boolean;
}

function freshBook(): AssetBook {
  return {
    hist: [], emaFast: null, emaSlow: null, units: 0n, lastPx: 0n, pending: null,
    bornStep: -1, basisPx: 0, peakPx: 0, addCount: 0, lastAddStep: -99,
    trendRun: 0, coolUntil: -1, isProbe: false, sleeve: '', negRun: 0,
    halved: false, halvedAt: -99, rollRun: 0, stoppedOut: false,
    dipArmedUntil: -1, dipArmedDepth: 0, wasConverted: false, lateTrimmed: false,
  };
}

interface PrevSnap {
  mom: number; r4: number; r12: number; r32: number; sigma: number; eff: number;
}

class LedgerBot {
  books = new Map<string, AssetBook>();
  cash: bigint = UNIT;
  stepIdx = -1;
  curStamp: number | null = null;
  equityPeak = Number(UNIT);
  breakerResumeAt = -1;
  fillsDone = 0;
  deRiskUntil = -1;
  exitPeakByAsset = new Map<string, number>();
  exitStepByAsset = new Map<string, number>();
  prevSnap = new Map<string, PrevSnap>();
  // [avgR4, avgR12, breadth, avgR32, avgEff] from the previous step's snapshot.
  prevMarket: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  lossRun = 0;
  streakResumeAt = -1;

  bookOf(asset: string): AssetBook {
    let b = this.books.get(asset);
    if (b === undefined) {
      b = freshBook();
      this.books.set(asset, b);
    }
    return b;
  }

  equityNow(): bigint {
    let total = this.cash;
    for (const b of this.books.values()) if (b.units > 0n) total += markValue(b.units, b.lastPx);
    return total;
  }
  exposureNow(): number {
    const eq = this.equityNow();
    if (eq <= 0n) return 0;
    let held = 0n;
    for (const b of this.books.values()) if (b.units > 0n) held += markValue(b.units, b.lastPx);
    return Number(held) / Number(eq);
  }
  weightOf(b: AssetBook): number {
    const eq = this.equityNow();
    if (eq <= 0n || b.units <= 0n) return 0;
    return Number(markValue(b.units, b.lastPx)) / Number(eq);
  }
  reservedCash(): bigint {
    let sum = 0n;
    for (const b of this.books.values())
      if (b.pending !== null && b.pending.side === 'buy') sum += b.pending.amount;
    return sum;
  }

  settlePending(b: AssetBook, stamp: number, openPx: bigint, closePx: bigint): void {
    const pend = b.pending;
    b.pending = null;
    if (pend === null) return;
    if (stamp !== pend.decidedAt + STEP_MS) return;
    if (pend.side === 'buy') {
      const got = (netOfFee(pend.amount) * UNIT) / openPx;
      if (got <= 0n) return;
      this.cash -= pend.amount;
      if (b.units === 0n) {
        b.bornStep = this.stepIdx;
        b.basisPx = Number(closePx) / 1e12;
        b.peakPx = b.basisPx;
        b.addCount = 0;
        b.lastAddStep = this.stepIdx - 1;
        b.halved = false;
        b.negRun = 0;
        b.rollRun = 0;
        b.lateTrimmed = false;
      }
      b.units += got;
      this.fillsDone += 1;
    } else {
      this.cash += netOfFee(markValue(pend.amount, openPx));
      b.units -= pend.amount;
      this.fillsDone += 1;
      if (b.units <= 0n) {
        b.units = 0n;
        b.isProbe = false;
        b.sleeve = '';
        b.halved = false;
        b.stoppedOut = false;
      }
    }
  }

  lookbackRet(b: AssetBook, n: number): number {
    const h = b.hist;
    if (h.length <= n) return 0;
    return h[h.length - 1] / h[h.length - 1 - n] - 1;
  }
  sigma24(b: AssetBook, n = 24): number {
    const h = b.hist;
    const m = Math.min(h.length - 1, n);
    if (m < 4) return CFG.volRef;
    let mu = 0;
    const rets: number[] = [];
    for (let i = h.length - m; i < h.length; i++) {
      const r = Math.log(h[i] / h[i - 1]);
      rets.push(r);
      mu += r;
    }
    mu /= rets.length;
    let varSum = 0;
    for (const r of rets) varSum += (r - mu) * (r - mu);
    return Math.max(Math.sqrt(varSum / rets.length), 1e-4);
  }
  effRatio(b: AssetBook, n = 16): number {
    const h = b.hist;
    if (h.length <= n) return 0;
    let pathLen = 0;
    for (let i = h.length - n; i < h.length; i++) pathLen += Math.abs(h[i] - h[i - 1]);
    return pathLen > 0 ? Math.abs(h[h.length - 1] - h[h.length - 1 - n]) / pathLen : 0;
  }
  momScore(b: AssetBook): number {
    const sg = this.sigma24(b);
    return 0.55 * (this.lookbackRet(b, 12) / (sg * Math.sqrt(12))) + 0.45 * (this.lookbackRet(b, 4) / (sg * 2));
  }
  movingAvg(b: AssetBook, n = 20): number {
    const h = b.hist;
    if (h.length < n) return h.length > 0 ? h[h.length - 1] : 0;
    let sum = 0;
    for (let i = h.length - n; i < h.length; i++) sum += h[i];
    return sum / n;
  }

  refreshSnapshot(): void {
    const snap = new Map<string, PrevSnap>();
    for (const [a, b] of this.books) {
      if (b.hist.length > 12) {
        snap.set(a, {
          mom: this.momScore(b), r4: this.lookbackRet(b, 4), r12: this.lookbackRet(b, 12),
          r32: this.lookbackRet(b, 32), sigma: this.sigma24(b), eff: this.effRatio(b),
        });
      }
    }
    if (snap.size > 0) {
      const xs = [...snap.values()];
      const mean = (f: (x: PrevSnap) => number) => xs.reduce((acc, x) => acc + f(x), 0) / xs.length;
      this.prevMarket = [
        mean((x) => x.r4), mean((x) => x.r12),
        xs.filter((x) => x.r4 > 0).length,
        mean((x) => x.r32), mean((x) => x.eff),
      ];
    }
    this.prevSnap = snap;
  }

  computeTargets(totalExpo: number): Map<string, number> {
    const raw = new Map<string, number>();
    for (const [a, x] of this.prevSnap) {
      raw.set(a, Math.pow(Math.max(x.mom - CFG.softCut, 0), 0.75) * Math.sqrt(CFG.volRef / Math.max(x.sigma, 1e-4)));
    }
    if (raw.size > 0) {
      let leader = '';
      let best = -Infinity;
      for (const [a, v] of raw) if (v > best) { best = v; leader = a; }
      raw.set(leader, (raw.get(leader) as number) * CFG.leaderBoost);
    }
    let denom = 0;
    for (const v of raw.values()) denom += v;
    if (denom <= 0) return new Map();
    const w = new Map<string, number>();
    for (const [a, v] of raw) w.set(a, (totalExpo * v) / denom);
    let spill = 0;
    for (const [a, v] of w) {
      if (v > CFG.assetCap) {
        spill += v - CFG.assetCap;
        w.set(a, CFG.assetCap);
      }
    }
    if (spill > 0) {
      const room = [...w.entries()].filter(([, v]) => v < CFG.assetCap).map(([a]) => a);
      if (room.length > 0) {
        const each = spill / room.length;
        for (const a of room) w.set(a, Math.min(CFG.assetCap, (w.get(a) as number) + each));
      }
    }
    return w;
  }

  placeBuy(b: AssetBook, stamp: number, wantedPct: number): Decision | null {
    let pct = wantedPct;
    if (this.stepIdx < this.deRiskUntil) pct = Math.max(20, Math.trunc(pct * 0.6));
    const sigmas: number[] = [];
    for (const x of this.books.values()) if (x.hist.length >= 25) sigmas.push(this.sigma24(x));
    if (sigmas.length > 0) {
      const meanSigma = sigmas.reduce((a, v) => a + v, 0) / sigmas.length;
      if (meanSigma > CFG.volTarget) pct = Math.max(20, Math.trunc((pct * CFG.volTarget) / meanSigma));
    }
    pct = Math.max(20, Math.min(100, Math.trunc(pct)));
    const eq = this.equityNow();
    const free = this.cash - this.reservedCash();
    if (floorDivPos(eq * BigInt(pct), 100n) > free) {
      pct = eq > 0n ? Number(floorDivPos(free * 100n, eq)) : 0;
      if (pct < 20) return null;
    }
    let spend = floorDivPos(eq * BigInt(pct), 100n);
    const leftover = free - spend;
    if (floorDivPos(eq, 100n) < leftover && leftover < floorDivPos(eq * 20n, 100n)) {
      const bigger = Number(floorDivPos((free - floorDivPos(eq, 100n)) * 100n, eq));
      if (bigger > pct) {
        pct = Math.min(100, bigger);
        spend = floorDivPos(eq * BigInt(pct), 100n);
      }
    }
    b.pending = { side: 'buy', amount: spend, decidedAt: stamp };
    return { action: 'buy', pct };
  }

  exitAll(b: AssetBook, stamp: number, asset: string): Decision {
    this.exitPeakByAsset.set(asset, b.peakPx);
    this.exitStepByAsset.set(asset, this.stepIdx);
    b.pending = { side: 'sell', amount: b.units, decidedAt: stamp };
    const losing = b.basisPx > 0 && b.hist[b.hist.length - 1] < b.basisPx * 1.006;
    const cool = b.sleeve === 'dip' ? (b.stoppedOut ? 8 : 3) : losing ? CFG.coolAfterLoss : CFG.coolSteps;
    b.coolUntil = this.stepIdx + cool;
    if (!b.isProbe && b.sleeve !== 'dip') {
      if (losing) {
        this.lossRun += 1;
        if (this.lossRun >= CFG.streakLimit) {
          this.streakResumeAt = this.stepIdx + CFG.streakCoolSteps;
          this.lossRun = 0;
        }
      } else {
        this.lossRun = 0;
      }
    }
    return { action: 'sell', pct: 100 };
  }

  exitPart(b: AssetBook, stamp: number, share: number): Decision | null {
    const wNow = this.weightOf(b);
    const pct = Math.max(20, Math.min(100, roundHalfEven(share * wNow * 100)));
    const eq = this.equityNow();
    const want = floorDivPos(eq * BigInt(pct), 100n);
    let q = b.lastPx > 0n ? (want * UNIT) / b.lastPx : 0n;
    if (q <= 0n) return null;
    if (q >= b.units) q = b.units;
    b.pending = { side: 'sell', amount: q, decidedAt: stamp };
    return { action: 'sell', pct };
  }

  isStrongThrust(): boolean {
    const [avg4, avg12, breadth] = this.prevMarket;
    return avg4 >= CFG.strongR4 && avg12 >= CFG.strongR12 && breadth >= CFG.breadthMin;
  }
  isWeakThrust(): boolean {
    const [avg4, avg12, breadth] = this.prevMarket;
    return avg4 >= CFG.weakR4 && avg12 >= CFG.weakR12 && breadth >= CFG.breadthMin;
  }
  anyThrust(): boolean {
    return this.isStrongThrust() || this.isWeakThrust();
  }

  // Placeholder decision path; the sleeve logic is layered in below.
  onCandle(asset: string, stamp: number, openPx: bigint, closePx: bigint): Decision {
    const b = this.bookOf(asset);
    if (stamp !== this.curStamp) {
      this.refreshSnapshot();
      this.curStamp = stamp;
      this.stepIdx += 1;
    }
    this.settlePending(b, stamp, openPx, closePx);
    b.lastPx = closePx;
    const cf = Number(closePx) / 1e12;
    b.hist.push(cf);
    if (b.emaFast === null || b.emaSlow === null) {
      b.emaFast = cf;
      b.emaSlow = cf;
    } else {
      b.emaFast += (2 / 13) * (cf - b.emaFast);
      b.emaSlow += (2 / 33) * (cf - b.emaSlow);
    }
    const eqNow = Number(this.equityNow());
    if (eqNow > this.equityPeak) this.equityPeak = eqNow;
    if (this.breakerResumeAt >= 0 && this.stepIdx >= this.breakerResumeAt) {
      this.equityPeak = eqNow;
      this.breakerResumeAt = -1;
    }
    const ddNow = this.equityPeak > 0 ? (this.equityPeak - eqNow) / this.equityPeak : 0;
    try {
      const dec = b.units > 0n ? this.manageHeld(b, stamp, cf, ddNow, asset) : this.tryEntry(b, stamp, cf, ddNow, asset);
      return dec ?? HOLD_DECISION;
    } catch {
      return HOLD_DECISION;
    }
  }

  manageHeld(b: AssetBook, stamp: number, cf: number, dd: number, asset: string): Decision | null {
    if (cf > b.peakPx) b.peakPx = cf;
    const age = this.stepIdx - b.bornStep;
    const sg = this.sigma24(b);
    const gain = b.basisPx > 0 ? cf / b.basisPx - 1 : 0;
    const peakGain = b.basisPx > 0 ? b.peakPx / b.basisPx - 1 : 0;
    const mom = this.momScore(b);
    const lateHold = this.stepIdx >= CFG.holdFromStep && !b.isProbe;
    if (dd > CFG.hardBreaker) {
      this.breakerResumeAt = this.stepIdx + CFG.breakerCoolSteps;
      this.deRiskUntil = this.stepIdx + 64;
      this.lossRun = 0;
      return this.exitAll(b, stamp, asset);
    }
    const h = b.hist;
    const r1 = h.length >= 2 ? h[h.length - 1] / h[h.length - 2] - 1 : 0;
    const r2 = h.length >= 3 ? h[h.length - 1] / h[h.length - 3] - 1 : 0;
    const stopDist = b.isProbe ? 0.012 : lateHold ? 0.03 : Math.min(Math.max(CFG.hardStop, 5.5 * sg), 0.035);
    if (cf < b.basisPx * (1 - stopDist)) return this.exitAll(b, stamp, asset);
    if (b.sleeve === 'dip') return this.manageDip(b, stamp, cf, asset);
    if (r2 < CFG.shockFullBar || r1 < CFG.shock1Bar - 0.008) return this.exitAll(b, stamp, asset);
    if (r1 < CFG.shock1Bar || r2 < CFG.shock2Bar) {
      if (lateHold) {
        // Ride out late noise; the closing sale marks the position anyway.
      } else if (b.halved) {
        return this.exitAll(b, stamp, asset);
      } else {
        b.halved = true;
        b.halvedAt = this.stepIdx;
        return this.exitPart(b, stamp, 0.5);
      }
    }
    if (b.halved && this.stepIdx > b.halvedAt) {
      if (
        this.stepIdx >= b.halvedAt + 2 &&
        ((mom < 0.65 && this.lookbackRet(b, 4) < 0 && this.lookbackRet(b, 12) < 0.016) || (mom < 0 && this.lookbackRet(b, 12) < 0))
      ) {
        return this.exitAll(b, stamp, asset);
      }
      if (this.lookbackRet(b, 4) > 0.004 && mom > 0.8) b.halved = false;
    }
    if (b.sleeve === 'probe_ign' && this.isStrongThrust()) b.sleeve = 'ign';
    if (lateHold) {
      // No time remains to earn back a late drawdown, so an extended winner banks
      // half into strength once; afterwards late adds stop everywhere, since
      // re-levering the freed cash would undo the protection.
      if (
        this.stepIdx >= CFG.lateFromStep && !b.lateTrimmed && gain > CFG.lateGainMin &&
        cf > (b.emaFast as number) * (1 + CFG.lateStretch)
      ) {
        b.lateTrimmed = true;
        return this.exitPart(b, stamp, CFG.lateTrimShare);
      }
      const trimmedSomewhere = [...this.books.values()].some((x) => x.lateTrimmed);
      if (mom > 1.2 && this.stepIdx < 280 && this.stepIdx - b.lastAddStep >= 2 && !trimmedSomewhere) {
        const targets = this.computeTargets(CFG.expoIgnition);
        const want = targets.get(asset) ?? 0;
        const have = this.weightOf(b);
        if (want - have >= 0.05) {
          const dec = this.placeBuy(b, stamp, Math.min(CFG.addCapPct, roundHalfEven((want - have) * 100)));
          if (dec !== null) {
            b.addCount += 1;
            b.lastAddStep = this.stepIdx;
          }
          return dec;
        }
      }
      return null;
    }
    let trail = Math.min(Math.max(CFG.trailMult * sg, CFG.trailLo), CFG.trailHi);
    if (b.isProbe) trail = 0.012;
    // Winners that once gained over 7% trail tighter, locking in half early on a
    // rollover instead of surrendering the full band.
    if (peakGain > CFG.protectGain) trail = Math.min(trail, CFG.protectTrail);
    if (cf < b.peakPx * (1 - trail - 0.012)) return this.exitAll(b, stamp, asset);
    if (cf < b.peakPx * (1 - trail) && (mom < 0.5 || this.lookbackRet(b, 4) < -0.002)) {
      if (b.halved) return this.exitAll(b, stamp, asset);
      b.halved = true;
      b.halvedAt = this.stepIdx;
      return this.exitPart(b, stamp, 0.5);
    }
    if (peakGain > 0.02 && cf < b.basisPx * 1.003 && mom < 0.5) return this.exitAll(b, stamp, asset);
    const trendLike = b.sleeve === 'ign' || b.sleeve === 'trend' || b.sleeve === 'probe_ign';
    if (trendLike && age >= 4 && gain < 0 && mom < 0.8 && this.lookbackRet(b, 12) < 0.012) {
      return this.exitAll(b, stamp, asset);
    }
    if (trendLike && age >= 14 && gain < 0.006 && mom < 0.8) {
      return this.exitAll(b, stamp, asset);
    }
    const peerR12: number[] = [];
    for (const [other, x] of this.prevSnap) if (other !== asset) peerR12.push(x.r12);
    const peerAvg = peerR12.length > 0 ? peerR12.reduce((a, v) => a + v, 0) / peerR12.length : 0;
    const pxGateOk = peerAvg >= 0.008 ? cf < (b.emaSlow as number) * 1.008 : cf < (b.emaFast as number) * 1.006;
    if (gain > CFG.rollGainMin && this.lookbackRet(b, 4) < 0 && mom < CFG.rollScoreMax && this.lookbackRet(b, 12) < CFG.rollR12Max && pxGateOk) {
      b.rollRun += 1;
      if (b.rollRun >= 2) {
        if (b.halved) return this.exitAll(b, stamp, asset);
        b.halved = true;
        b.halvedAt = this.stepIdx;
        b.rollRun = 0;
        return this.exitPart(b, stamp, 0.5);
      }
    } else {
      b.rollRun = 0;
    }
    b.negRun = mom < 0 ? b.negRun + 1 : 0;
    if (b.negRun >= 2 && this.lookbackRet(b, 12) < 0 && age >= 6) return this.exitAll(b, stamp, asset);
    if (age >= CFG.timeStopAge && gain < 0.004) return this.exitAll(b, stamp, asset);
    if (age >= 8 && mom < 0) {
      for (const [other, x] of this.prevSnap) {
        if (other !== asset && x.mom > 1.8 && (this.books.get(other) as AssetBook).units === 0n) {
          return this.exitAll(b, stamp, asset);
        }
      }
    }
    // A shallow pullback inside a winning trend is bought, not feared.
    if (
      !b.isProbe && (b.sleeve === 'ign' || b.sleeve === 'trend') && gain > 0.01 && cf < b.peakPx * 0.985 &&
      mom > 0.8 && this.stepIdx - b.lastAddStep >= 6 && this.exposureNow() < 0.98 && dd <= CFG.softBreaker
    ) {
      const dec = this.placeBuy(b, stamp, 20);
      if (dec !== null) {
        b.addCount += 1;
        b.lastAddStep = this.stepIdx;
      }
      return dec;
    }
    if (!b.isProbe && this.stepIdx < STEPS_TOTAL - 8 && this.stepIdx >= this.breakerResumeAt) {
      const thrusting = this.anyThrust();
      const targets = this.computeTargets(thrusting ? CFG.expoIgnition : CFG.expoTrend);
      const want = targets.get(asset) ?? 0;
      const have = this.weightOf(b);
      const avg4 = this.prevMarket[0];
      const minGap = thrusting && avg4 > 0.008 ? 1 : 2;
      if (this.stepIdx - b.lastAddStep < minGap) return null;
      if (b.wasConverted && gain < 0.012) return null;
      let confirmed: boolean;
      if (b.sleeve === 'probe_ign') {
        confirmed = mom > 1.8 && gain > 0.005;
      } else if (age <= 6) {
        confirmed = avg4 > 0.004 && mom > 1.2;
      } else {
        confirmed =
          (mom > 0.8 && this.lookbackRet(b, 4) > -0.003 && gain >= 0.004) ||
          (b.sleeve === 'trend' && mom > 0.3 && this.effRatio(b, 32) > 0.4 && gain > 0);
      }
      let blocked = dd > CFG.softBreaker && !(gain > 0.015 && mom > 1.2);
      if (this.stepIdx < this.streakResumeAt && !(gain > 0.015 && mom > 1.2)) blocked = true;
      if (!blocked && confirmed && want - have >= 0.05 && cf > b.basisPx * 0.998 && b.addCount < 5) {
        let addPct = Math.min(CFG.addCapPct, roundHalfEven((want - have) * 100));
        if (want - have >= 0.15 && mom > 1.2) addPct = Math.max(addPct, 25);
        const eqNow = this.equityNow();
        const freeNow = this.cash - this.reservedCash();
        let peerNeedsCash = false;
        for (const [other, ob] of this.books) {
          if (other !== asset && (targets.get(other) ?? 0) - this.weightOf(ob) >= 0.15) peerNeedsCash = true;
        }
        if (peerNeedsCash && freeNow - floorDivPos(eqNow * BigInt(addPct), 100n) < floorDivPos(eqNow * 20n, 100n)) {
          addPct = Number(floorDivPos((freeNow - floorDivPos(eqNow * 20n, 100n)) * 100n, eqNow));
          if (addPct < 20) return null;
        }
        const dec = this.placeBuy(b, stamp, addPct);
        if (dec !== null) {
          b.addCount += 1;
          b.lastAddStep = this.stepIdx;
        }
        return dec;
      }
    }
    return null;
  }

  manageDip(b: AssetBook, stamp: number, cf: number, asset: string): Decision | null {
    const age = this.stepIdx - b.bornStep;
    const gain = b.basisPx > 0 ? cf / b.basisPx - 1 : 0;
    const sg = this.sigma24(b);
    const stopDist = Math.min(CFG.dipStopCap, Math.max(CFG.dipStopFloor, 3.0 * sg));
    if (cf < b.basisPx * (1 - stopDist)) {
      b.stoppedOut = true;
      return this.exitAll(b, stamp, asset);
    }
    const depthNow = cf > 0 ? this.movingAvg(b, b.hist.length >= 48 ? 48 : 32) / cf - 1 : 0;
    const mom = this.momScore(b);
    // One averaging-down tranche if the dip deepens well past its armed depth.
    if (
      b.addCount === 0 && age <= 16 && depthNow >= b.dipArmedDepth + 0.006 &&
      this.exposureNow() < 0.75 && this.prevMarket[1] >= -0.016
    ) {
      const dec = this.placeBuy(b, stamp, 20);
      if (dec !== null) {
        b.addCount += 1;
        b.lastAddStep = this.stepIdx;
      }
      return dec;
    }
    if (mom > 1.5 && this.lookbackRet(b, 4) > 0.012 && (this.prevMarket[2] >= 2 || this.lookbackRet(b, 4) >= 0.016)) {
      b.sleeve = 'trend';
      b.wasConverted = true;
      return null;
    }
    if (mom > 1.2 && this.lookbackRet(b, 4) > 0.008 && this.prevMarket[1] > 0 && this.prevMarket[2] >= 2 && gain < 0.01) {
      b.sleeve = 'trend';
      b.wasConverted = true;
      return null;
    }
    const bounceSpent =
      (age >= 40 || (age >= CFG.dipMaxAge && depthNow < 0.008 && gain <= 0)) &&
      mom <= 1.0 &&
      !(mom > 0.3 && this.lookbackRet(b, 4) > 0);
    if (gain >= CFG.dipTakeProfit || bounceSpent || (gain > CFG.dipMeanTouch && cf >= this.movingAvg(b, 32) * 0.999)) {
      return this.exitAll(b, stamp, asset);
    }
    if (this.prevMarket[1] < -0.016) return this.exitAll(b, stamp, asset);
    return null;
  }

  tryEntry(b: AssetBook, stamp: number, cf: number, dd: number, asset: string): Decision | null {
    if (b.hist.length < CFG.warmupBars) return null;
    if (this.fillsDone === 0 && this.stepIdx >= CFG.fallbackFrom) return this.fallbackProbe(b, stamp, asset);
    if (this.stepIdx >= CFG.lastEntryStep) return null;
    if (this.stepIdx < this.breakerResumeAt) return null;
    const mom = this.momScore(b);
    const [avg4, avg12, , , avgEff] = this.prevMarket;
    if (this.stepIdx < this.streakResumeAt) {
      if (this.isStrongThrust() && mom >= 1.2) {
        this.streakResumeAt = -1;
        this.lossRun = 0;
      } else {
        return null;
      }
    }
    if (dd > CFG.softBreaker && !(this.isStrongThrust() && mom >= 1.2)) return null;
    let reclaiming = false;
    const priorPeak = this.exitPeakByAsset.get(asset);
    if (
      priorPeak !== undefined && this.stepIdx - (this.exitStepByAsset.get(asset) ?? -99) <= 10 &&
      cf > priorPeak && mom > 1.6 && this.isStrongThrust()
    ) {
      reclaiming = true;
    }
    if (this.stepIdx < b.coolUntil && !reclaiming) return null;
    const trendReady =
      mom >= CFG.trendScoreMin && this.lookbackRet(b, 12) >= CFG.trendR12Min && this.effRatio(b) >= CFG.trendErMin &&
      avg12 >= CFG.trendAvg12Min && (b.emaFast as number) > (b.emaSlow as number);
    b.trendRun = trendReady ? b.trendRun + 1 : 0;
    let sleeve = '';
    const effOk = avgEff >= CFG.erAvgGate || this.effRatio(b) >= 0.35;
    const soloThrust = this.lookbackRet(b, 4) >= CFG.ownThrustR4 && avg4 >= CFG.ownThrustAvg4 && avg12 >= 0.006 && mom >= 1.2;
    if (this.isStrongThrust() && mom >= CFG.ignScoreMin && effOk) {
      sleeve = 'ign';
    } else if (reclaiming && effOk) {
      sleeve = 'reclaim';
    } else if ((this.isWeakThrust() && mom >= CFG.ignScoreMin && effOk) || (soloThrust && effOk)) {
      sleeve = 'probe_ign';
    } else if (b.trendRun >= CFG.trendPersist) {
      sleeve = 'trend';
    } else if (
      b.hist.length > 96 && this.lookbackRet(b, 96) > 0.012 && this.effRatio(b, 32) > 0.4 && this.lookbackRet(b, 4) > 0.003 &&
      b.emaFast !== null && b.emaSlow !== null && b.emaFast > b.emaSlow && avg12 > 0.002 && mom > 0.3
    ) {
      sleeve = 'trend';
    }
    if (sleeve === '') return this.tryDip(b, stamp, cf);
    const targets = this.computeTargets(sleeve === 'ign' || sleeve === 'probe_ign' ? CFG.expoIgnition : CFG.expoTrend);
    let want = targets.get(asset) ?? 0;
    if (sleeve === 'ign') {
      want = want > 0 ? Math.min(want, CFG.stageIgnition) : CFG.stageIgnition;
    } else if (sleeve === 'probe_ign') {
      want = 0.2;
    } else if (sleeve === 'trend') {
      want = want > 0 ? Math.min(want, CFG.stageTrend) : CFG.stageTrend;
    } else {
      want = want > 0 ? Math.min(Math.max(want, CFG.stageReclaim), 0.3) : CFG.stageReclaim;
    }
    if (want < CFG.minTargetW && sleeve !== 'reclaim') {
      const ranked = [...this.prevSnap.entries()].sort((x, y) => y[1].mom - x[1].mom);
      if (ranked.length === 0 || ranked[0][0] !== asset) return null;
      want = Math.max(want, 0.22);
    }
    const dec = this.placeBuy(b, stamp, roundHalfEven(want * 100));
    if (dec !== null) {
      b.sleeve = sleeve;
      b.trendRun = 0;
    }
    return dec;
  }

  inRangeRegime(b: AssetBook): boolean {
    const n = b.hist.length > 96 ? 96 : b.hist.length > 48 ? 48 : 32;
    if (b.hist.length <= n) return false;
    if (Math.abs(this.lookbackRet(b, n)) >= 0.04) return false;
    const peers: number[] = [];
    for (const x of this.books.values()) if (x.hist.length > n) peers.push(this.lookbackRet(x, n));
    if (peers.length > 0 && Math.abs(peers.reduce((a, v) => a + v, 0) / peers.length) >= 0.025) return false;
    return true;
  }

  tryDip(b: AssetBook, stamp: number, cf: number): Decision | null {
    if (this.stepIdx < b.coolUntil) return null;
    if (!this.inRangeRegime(b)) return null;
    if (this.exposureNow() >= CFG.dipExpoCap) return null;
    const eq = this.equityNow();
    let dipExpo = 0;
    for (const x of this.books.values()) {
      if (x.sleeve === 'dip' && x.units > 0n) dipExpo += this.weightOf(x);
      if (x.sleeve === 'dip' && x.pending !== null && x.pending.side === 'buy') {
        dipExpo += Number(x.pending.amount) / Number(eq);
      }
    }
    if (dipExpo >= CFG.dipBudget) return null;
    if (this.prevMarket[1] < -0.016) return null;
    const sg = this.sigma24(b);
    if (sg > 0.006) return null;
    const depthNow = cf > 0 ? this.movingAvg(b, b.hist.length >= 48 ? 48 : 32) / cf - 1 : 0;
    if (depthNow >= Math.max(0.01, CFG.dipArmMult * sg)) {
      b.dipArmedUntil = this.stepIdx + 3;
      b.dipArmedDepth = Math.max(this.stepIdx <= b.dipArmedUntil ? b.dipArmedDepth : 0, depthNow);
    }
    if (this.stepIdx > b.dipArmedUntil || b.dipArmedDepth < 0.004 || depthNow < 0) return null;
    const h = b.hist;
    const r1 = h.length >= 2 ? h[h.length - 1] / h[h.length - 2] - 1 : 0;
    const fallPaused =
      (this.lookbackRet(b, 2) >= -0.0035 && (depthNow >= 0.015 || r1 > 0)) ||
      r1 > 0.002 ||
      (depthNow >= 0.014 && this.lookbackRet(b, 2) >= -0.004);
    if (!fallPaused) return null;
    if (this.momScore(b) < CFG.dipScoreFloor) return null;
    if (depthNow < 0.01 && this.momScore(b) <= -0.3) return null;
    let pct = b.dipArmedDepth >= 0.018 ? 55 : b.dipArmedDepth >= 0.012 ? 50 : b.dipArmedDepth >= 0.01 ? 45 : 40;
    pct = Math.min(pct, Math.trunc((CFG.dipBudget - dipExpo) * 100));
    if (pct < 20) return null;
    const ddNow = this.equityPeak > 0 ? (this.equityPeak - Number(eq)) / this.equityPeak : 0;
    if (ddNow > 0.005 && b.dipArmedDepth < 0.018) return null;
    const dec = this.placeBuy(b, stamp, pct);
    if (dec !== null) {
      b.sleeve = 'dip';
      b.trendRun = 0;
    }
    return dec;
  }

  fallbackProbe(b: AssetBook, stamp: number, asset: string): Decision | null {
    if (this.stepIdx >= STEPS_TOTAL - 2) return null;
    const ranked = [...this.prevSnap.entries()].sort((x, y) => y[1].mom - x[1].mom);
    if (ranked.length === 0 || ranked[0][0] !== asset) return null;
    if (this.stepIdx < CFG.fallbackHard) {
      if (!((b.emaFast as number) > (b.emaSlow as number) && this.lookbackRet(b, 12) > -0.002)) return null;
    }
    const dec = this.placeBuy(b, stamp, 20);
    if (dec !== null) {
      b.isProbe = true;
      b.sleeve = 'probe';
    }
    return dec;
  }
}

interface ParsedCandle { asset: string; stamp: number; openPx: bigint; closePx: bigint }

function parseLine(line: string): ParsedCandle | null {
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
  return { asset, stamp: t as number, openPx: BigInt(open), closePx: BigInt(close) };
}

async function* readLines(): AsyncGenerator<string> {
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

const bot = new LedgerBot();
for await (const line of readLines()) {
  let dec: Decision = HOLD_DECISION;
  try {
    const candle = parseLine(line);
    if (candle !== null) dec = bot.onCandle(candle.asset, candle.stamp, candle.openPx, candle.closePx);
  } catch {
    dec = HOLD_DECISION;
  }
  if (!process.stdout.write(`${JSON.stringify(dec)}\n`)) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
