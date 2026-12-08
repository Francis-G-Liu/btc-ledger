import sys; sys.path.insert(0,".")
from sim import run_ts_bot
from eval import BASE, perturb
for seed in (11,16):
    t = perturb(BASE, seed)
    for bot,label in [("../main.ts","v29"),("var30-combo3.ts","combo3")]:
        r = run_ts_bot(bot,t)
        print(f"seed{seed} {label} score={r['score']:.4f} fin={r['final']:.4f} dd={r['dd']*100:.2f}% tr={r['trades']}")
        print("  ", r["log"])
