// BTC Ledger bot: drawdown-aware trend following on BTC-quoted 15-minute candles.
//
// Protocol (agent-fun/btc-ledger/v1): read one JSON candle line per asset per 15-minute step on stdin, answer
// exactly one JSON decision line per input line on stdout, exit when stdin closes. Prices are integer pBTC
// (10^-12 BTC) per whole unit, sent as decimal strings.
//
// Strategy (see STRATEGY.md): long-only relative-strength trend following against BTC. Enter an asset only when
// a multi-hour uptrend versus BTC is confirmed (fast EMA above slow EMA, 8-hour momentum above a threshold,
// price near its 16-hour high, long-horizon momentum not negative, at least two of the three assets trending
// up). Size positions by volatility, add once on strength, and exit on trend break, a volatility-scaled
// trailing stop, a momentum roll-over, a stale-position time stop, or a portfolio drawdown circuit breaker.
// A late-window fallback probe guarantees at least one filled trade (the prize-eligibility bar) even in a
// relentless downtrend.
//
// The bot mirrors the ledger's exact integer accounting (fills at the next candle's open, 0.3% fee,
// percent-of-holdings sizing) so its internal equity estimate tracks the official one. Everything is
// deterministic: no randomness, no clock, no network, no imports. Money math is BigInt; indicators use
// ordinary double arithmetic on the same inputs every run, so two runs decide identically.

const P = 10n ** 12n; // pBTC per BTC; also quantity units per whole asset unit
const STEP_MS = 15 * 60_000;
const TOTAL_STEPS = 288; // window length fixed by the rules

// --- strategy parameters (chosen on a broad plateau, see STRATEGY.md) ---
const EMA_FAST = 8;
const EMA_SLOW = 32;
const WARMUP = 40; // candles of history before any entry
const MOM_N = 32; // 8-hour momentum lookback (candles)
const MOM_MIN = 0.012; // entry needs +1.2% over MOM_N
const ENTRY_EMA_EPS = 0.0005; // fast EMA must clear slow EMA by this fraction
const EXIT_EMA_EPS = 0.001; // exit when fast EMA falls this far below slow EMA
const LONG_N = 96; // 24-hour regime lookback
const LONG_MIN = -0.01; // asset's LONG_N momentum must be above -1%
const LONG_AVG_MIN = -0.01; // cross-asset average LONG_N momentum likewise
const DONCHIAN_N = 64; // entry needs price within DONCHIAN_EPS of the 16h high
const DONCHIAN_EPS = 0.002;
const MIN_UP_ASSETS = 2; // cross-asset confirmation
const SIZE_BASE = 40; // entry size, percent of total holdings
const SIZE_MAX = 50;
const MAX_EXPOSURE = 0.85; // cap on total position value / equity
const VOL_N = 32; // volatility lookback (candles)
const VOL_REF = 0.004; // reference 15-minute volatility for sizing
const STOP_MIN = 0.025; // trailing-stop floor (2.5% below peak close)
const STOP_MAX = 0.05; // trailing-stop cap
const STOP_VOL_MULT = 5.0; // stop = clamp(STOP_VOL_MULT * vol, STOP_MIN, STOP_MAX)
const MOM_EXIT_N = 24; // momentum roll-over exit lookback
const MOM_EXIT_MIN = -0.012; // exit when MOM_EXIT_N momentum below -1.2%
const TIME_STOP = 96; // exit a position held this long without progress
const TIME_STOP_MIN_GAIN = 0.002;
const COOLDOWN = 6; // steps to wait after an exit before re-entering
const BREAKER_DD = 0.025; // portfolio drawdown circuit breaker (2.5%)
const BREAKER_COOL = 24; // steps the breaker keeps the bot flat
const NO_ENTRY_TAIL = 12; // no fresh entries in the last 12 steps
const MAX_ADDS = 1; // one add-on per position
const ADD_MIN_AGE = 8; // steps before an add-on is allowed
const ADD_MOM = 0.02; // add-on needs MOM_N momentum above +2%
const ADD_MIN_GAIN = 0.01; // ... and price 1% above the entry close
const ADD_SIZE = 25; // add-on size, percent of total holdings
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
  cooldownUntil: number;
  probe: boolean;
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
    cooldownUntil: -1,
    probe: false,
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
      }
    }
  }

  momentum(st: AssetState, n: number): number {
    const h = st.closes;
    if (h.length <= n) return 0;
    return h[h.length - 1] / h[h.length - 1 - n] - 1;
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

  tryBuy(st: AssetState, t: number, size: number): Decision {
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

  sellAll(st: AssetState, t: number): Decision {
    st.pending = { side: 'sell', amount: st.qty, t };
    st.cooldownUntil = this.step + COOLDOWN;
    return { action: 'sell', pct: 100 };
  }

  decide(candle: Candle): Decision {
    const st = this.state(candle.asset);
    if (candle.t !== this.curT) {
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
    const dd = this.eqPeak > 0 ? (this.eqPeak - eq) / this.eqPeak : 0;
    return st.qty > 0n ? this.managePosition(st, candle.t, cf, dd) : this.considerEntry(st, candle.t, cf, dd);
  }

  managePosition(st: AssetState, t: number, cf: number, dd: number): Decision {
    if (cf > st.peakClose) st.peakClose = cf;
    const stop = st.probe ? PROBE_STOP : Math.min(STOP_MAX, Math.max(STOP_MIN, STOP_VOL_MULT * this.volatility(st)));
    let exitNow = false;
    if (cf < st.peakClose * (1 - stop)) exitNow = true;
    if (st.emaF !== null && st.emaS !== null && st.emaF < st.emaS * (1 - EXIT_EMA_EPS)) exitNow = true;
    if (this.momentum(st, MOM_EXIT_N) < MOM_EXIT_MIN) exitNow = true;
    if (this.step - st.entryStep >= TIME_STOP && cf < st.entryClose * (1 + TIME_STOP_MIN_GAIN)) exitNow = true;
    if (dd > BREAKER_DD) {
      exitNow = true;
      this.breakerUntil = this.step + BREAKER_COOL;
    }
    if (exitNow) return this.sellAll(st, t);
    // add once on strength
    if (
      !st.probe &&
      st.adds < MAX_ADDS &&
      this.step - st.entryStep >= ADD_MIN_AGE &&
      this.step < TOTAL_STEPS - NO_ENTRY_TAIL &&
      this.momentum(st, MOM_N) > ADD_MOM &&
      cf > st.entryClose * (1 + ADD_MIN_GAIN) &&
      this.exposure() < MAX_EXPOSURE
    ) {
      const dec = this.tryBuy(st, t, ADD_SIZE);
      if (dec.action === 'buy') st.adds += 1;
      return dec;
    }
    return HOLD;
  }

  considerEntry(st: AssetState, t: number, cf: number, dd: number): Decision {
    const n = st.closes.length;
    if (n < WARMUP) return HOLD;
    // prize-eligibility fallback: guarantee a filled trade
    if (this.filledTrades === 0 && this.step >= FALLBACK_STEP) return this.fallbackEntry(st, t);
    if (this.step >= TOTAL_STEPS - NO_ENTRY_TAIL) return HOLD;
    if (this.step < st.cooldownUntil || this.step < this.breakerUntil) return HOLD;
    if (dd > BREAKER_DD) {
      this.breakerUntil = this.step + BREAKER_COOL;
      return HOLD;
    }
    if (st.emaF === null || st.emaS === null) return HOLD;
    if (st.emaF <= st.emaS * (1 + ENTRY_EMA_EPS) || cf <= st.emaS) return HOLD;
    if (this.momentum(st, MOM_N) < MOM_MIN) return HOLD;
    if (!this.longMomentumOk(st)) return HOLD;
    if (n > DONCHIAN_N) {
      let hi = 0;
      for (let i = n - DONCHIAN_N; i < n; i++) if (st.closes[i] > hi) hi = st.closes[i];
      if (cf < hi * (1 - DONCHIAN_EPS)) return HOLD;
    }
    const { up, tot } = this.uptrendCount();
    if (tot >= 2 && up < MIN_UP_ASSETS) return HOLD;
    if (this.exposure() >= MAX_EXPOSURE) return HOLD;
    const vol = this.volatility(st);
    let size = SIZE_BASE;
    if (vol > VOL_REF) size = Math.floor((size * VOL_REF) / vol);
    size = Math.max(20, Math.min(SIZE_MAX, size));
    return this.tryBuy(st, t, size);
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
