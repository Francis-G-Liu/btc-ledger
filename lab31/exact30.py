import sys; sys.path.insert(0,".")
from sim import run_ts_bot
from eval import BASE, MIR
for bot in ["../main.ts","var30-mSpike098.ts","var30-mSpike098Tier.ts","var30-mSpike097.ts"]:
    r = run_ts_bot(bot, BASE); m = run_ts_bot(bot, MIR)
    print(f"{bot} prac={r['score']:.6f} fin={r['final']:.6f} dd={r['dd']*100:.4f}% tr={r['trades']} mir={m['score']:.6f}")
