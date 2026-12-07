"""Extended eval: quick battery + held-out perturbation seeds 11-20 + per-seed diffs vs v28 baseline."""
import math, random, statistics, sys
sys.path.insert(0, ".")
from data import load_quoted, ASSETS
from sim import run_ts_bot, mirror_candles
from eval import PERTS, BASE, MIR, perturb, boot_scores

HOLD = {s: perturb(BASE, s) for s in range(11, 21)}
BASE_BOT = "../main.ts"
_cache = {}

def scores(bot, tapes):
    return [run_ts_bot(bot, t)["score"] for t in tapes]

def heldout(bot, label=""):
    hs = scores(bot, [HOLD[s] for s in range(11, 21)])
    bs = scores(BASE_BOT, [HOLD[s] for s in range(11, 21)]) if bot != BASE_BOT else hs
    diffs = " ".join(f"{h-b:+.4f}" for h, b in zip(hs, bs))
    print(f"{label} hold11-20 worst={min(hs):.4f} mean={statistics.mean(hs):.4f} | base worst={min(bs):.4f} mean={statistics.mean(bs):.4f} | diffs {diffs}", flush=True)
    return hs

def perseed(bot, label=""):
    ps = scores(bot, [PERTS[s] for s in range(1, 11)])
    bs = scores(BASE_BOT, [PERTS[s] for s in range(1, 11)]) if bot != BASE_BOT else ps
    diffs = " ".join(f"{p-b:+.4f}" for p, b in zip(ps, bs))
    print(f"{label} pert1-10 worst={min(ps):.4f} mean={statistics.mean(ps):.4f} | diffs {diffs}", flush=True)
    return ps

if __name__ == "__main__":
    bot = sys.argv[1]
    label = sys.argv[2] if len(sys.argv) > 2 else bot
    perseed(bot, label)
    heldout(bot, label)
    if "--boot" in sys.argv:
        bs = boot_scores(bot)
        bb = boot_scores(BASE_BOT) if bot != BASE_BOT else bs
        srt = sorted(bs)
        print(f"{label} boot med={statistics.median(bs):.4f} p10={srt[1]:.4f} min={srt[0]:.4f} | base med={statistics.median(bb):.4f} p10={sorted(bb)[1]:.4f} min={sorted(bb)[0]:.4f}", flush=True)
