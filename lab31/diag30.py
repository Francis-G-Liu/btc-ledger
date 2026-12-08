import sys; sys.path.insert(0,".")
from data import load_quoted, ASSETS
from sim import run_ts_bot, mirror_candles
from eval import PERTS, BASE, MIR, perturb
import statistics

def show(bot,label,tapes):
    for name,t in tapes.items():
        r=run_ts_bot(bot,t)
        eq=r["equity"]
        peak=eq[0]; worst=(0,0,0)
        for i,e in enumerate(eq):
            peak=max(peak,e)
            dd=1-e/peak
            if dd>worst[0]: worst=(dd,i,peak)
        print(f"{label} {name}: score={r['score']:.4f} fin={r['final']:.4f} dd={r['dd']*100:.2f}% troughIdx={worst[1]} tr={r['trades']}")
        print("  trades:", r["log"])
        # equity around trough
        i=worst[1]
        print("  eq around trough:", [round(x/1e12,4) for x in eq[max(0,i-5):i+6]])
    print()

show("../main.ts","v29", {"practice":BASE,"mirror":MIR})
# pert per seed scores
for s in range(1,21):
    t = PERTS[s] if s<=10 else perturb(BASE,s)
    r=run_ts_bot("../main.ts",t)
    print(f"pert{s} score={r['score']:.4f} fin={r['final']:.4f} dd={r['dd']*100:.2f}% tr={r['trades']} log={r['log']}")
