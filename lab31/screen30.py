import sys, statistics
sys.path.insert(0, ".")
from eval import full_eval
bots = sys.argv[1:]
for b in bots:
    label = b.replace("var30-", "").replace(".ts", "")
    r = full_eval(b, label=label, quick=True)
    ps = r["p15"] + r["p610"]
    print(f"  ^ {label} pertMean={statistics.mean(ps):.4f} pertWorst={min(ps):.4f}", flush=True)
