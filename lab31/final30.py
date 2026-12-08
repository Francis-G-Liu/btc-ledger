import sys, statistics
sys.path.insert(0, ".")
from sim import run_ts_bot
from eval import BASE, MIR, PERTS, perturb, boot_scores, segment

def battery(bot, label):
    r = run_ts_bot(bot, BASE); m = run_ts_bot(bot, MIR)
    p110 = [run_ts_bot(bot, PERTS[s])["score"] for s in range(1,11)]
    h1120 = [run_ts_bot(bot, perturb(BASE,s))["score"] for s in range(11,21)]
    h2130 = [run_ts_bot(bot, perturb(BASE,s))["score"] for s in range(21,31)]
    s191 = run_ts_bot(bot, segment(BASE,192))["score"]
    s239 = run_ts_bot(bot, segment(BASE,240))["score"]
    bs = boot_scores(bot); bss = sorted(bs)
    print(f"{label} prac={r['score']:.6f} fin={r['final']:.6f} dd={r['dd']*100:.4f}% tr={r['trades']} rej={r['rejected']} mir={m['score']:.6f}")
    print(f"  pert1-10 worst={min(p110):.4f} mean={statistics.mean(p110):.4f} | hold11-20 worst={min(h1120):.4f} mean={statistics.mean(h1120):.4f} | hold21-30 worst={min(h2130):.4f} mean={statistics.mean(h2130):.4f}")
    print(f"  seg191={s191:.4f} seg239={s239:.4f} | boot med={statistics.median(bs):.4f} p10={bss[1]:.4f} min={bss[0]:.4f} mean={statistics.mean(bs):.4f}")
    return {"p110":p110,"h1120":h1120,"h2130":h2130,"boot":bs}

base = battery("../main.ts","v29")
for bot,label in [("var30-mSpike098.ts","mSpike098"),("var30-capD.ts","capD(mSpike098+grind56)")]:
    res = battery(bot,label)
    for k in ("p110","h1120","h2130"):
        diffs = " ".join(f"{a-b:+.4f}" for a,b in zip(res[k], base[k]))
        print(f"  {label} {k} diffs: {diffs}")
    bd = " ".join(f"{a-b:+.4f}" for a,b in zip(res["boot"], base["boot"]))
    print(f"  {label} boot diffs: {bd}")
