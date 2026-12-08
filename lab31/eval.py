"""v20 evaluation battery: practice, mirror, perturbation 1-10, segments, bootstrap.

Usage: python3 eval.py [bot.ts] [label] [--quick]
--quick skips bootstrap (for A/B screening); full run includes bootstrap.
"""
import math, random, statistics, sys
from data import load_quoted, ASSETS
from sim import run_ts_bot, mirror_candles

BASE = load_quoted()
MIR = mirror_candles(BASE)

def perturb(q, seed, sigma=0.0012):
    rng = random.Random(seed)
    out = {}
    for a in ASSETS:
        rows = []
        for c in q[a]:
            fo = math.exp(rng.gauss(0, sigma))
            fc = math.exp(rng.gauss(0, sigma))
            o = max(1, int(c["o"] * fo))
            cl = max(1, int(c["c"] * fc))
            h = max(o, cl, int(c["h"] * max(fo, fc)))
            l = min(o, cl, int(c["l"] * min(fo, fc)))
            rows.append({"t": c["t"], "o": o, "h": h, "l": l, "c": cl})
        out[a] = rows
    return out

PERTS = {s: perturb(BASE, s) for s in range(1, 11)}

def segment(q, hi):
    return {a: q[a][:hi] for a in ASSETS}

def bootstrap_tape(q, seed, block=24):
    """Resample joint 24-step blocks of log returns (all assets together),
    chained from each asset's first close. Opens follow previous close with
    the block's original open/close ratio preserved approximately."""
    rng = random.Random(1000 + seed)
    n = len(q["ETH"])
    rets = {}
    for a in ASSETS:
        cs = [c["c"] for c in q[a]]
        rets[a] = [math.log(cs[i] / cs[i - 1]) for i in range(1, n)]
    starts = list(range(0, n - 1 - block + 1, block))
    order = []
    while len(order) * block < n - 1:
        order.append(rng.choice(starts))
    out = {}
    for a in ASSETS:
        cs = [q[a][0]["c"]]
        for st in order:
            for k in range(block):
                cs.append(max(1, int(cs[-1] * math.exp(rets[a][st + k]))))
        cs = cs[:n]
        rows = []
        for i in range(n):
            o = cs[i - 1] if i > 0 else cs[0]
            rows.append({"t": q[a][i]["t"], "o": o, "h": max(o, cs[i]), "l": min(o, cs[i]), "c": cs[i]})
        out[a] = rows
    return out

BOOTS = None

def boot_scores(bot):
    global BOOTS
    if BOOTS is None:
        BOOTS = [bootstrap_tape(BASE, s) for s in range(1, 21)]
    return [run_ts_bot(bot, t)["score"] for t in BOOTS]

def full_eval(bot, label="", quick=False):
    r = run_ts_bot(bot, BASE)
    m = run_ts_bot(bot, MIR)
    p15 = [run_ts_bot(bot, PERTS[s])["score"] for s in range(1, 6)]
    p610 = [run_ts_bot(bot, PERTS[s])["score"] for s in range(6, 11)]
    s191 = run_ts_bot(bot, segment(BASE, 192))["score"]
    s239 = run_ts_bot(bot, segment(BASE, 240))["score"]
    line = (f"{label} prac={r['score']:.4f} fin={r['final']:.4f} dd={r['dd']*100:.2f}% tr={r['trades']} rej={r['rejected']} "
            f"| mir={m['score']:.4f} | p15w={min(p15):.4f} p110w={min(p15+p610):.4f} | seg191={s191:.4f} seg239={s239:.4f}")
    res = {"prac": r, "mir": m, "p15": p15, "p610": p610, "s191": s191, "s239": s239}
    if not quick:
        bs = boot_scores(bot)
        bs_sorted = sorted(bs)
        med = statistics.median(bs)
        p10 = bs_sorted[1]  # 2nd of 20 ~ p10
        line += f" | boot med={med:.4f} p10={p10:.4f} min={bs_sorted[0]:.4f}"
        res["boot"] = bs
        res["boot_med"] = med
        res["boot_p10"] = p10
    print(line, flush=True)
    return res

if __name__ == "__main__":
    bot = sys.argv[1] if len(sys.argv) > 1 else "../main.ts"
    label = sys.argv[2] if len(sys.argv) > 2 else bot
    quick = "--quick" in sys.argv
    full_eval(bot, label=label, quick=quick)
