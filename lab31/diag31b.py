import sys; sys.path.insert(0,".")
from eval import BASE
from sim import run_ts_bot
r = run_ts_bot("../main.ts", BASE)
eq=r["equity"]; P=10**12
print("step ETHc SOLc RAYc eq")
for s in range(240,288):
    print(s, BASE["ETH"][s]["c"], BASE["SOL"][s]["c"], BASE["RAY"][s]["c"], f"{eq[s+1]/P:.4f}")
print("--- dip3 zone")
for s in range(180,252,4):
    print(s, BASE["RAY"][s]["c"], f"{eq[s+1]/P:.4f}")
print("--- flat zones: max 48-step forward returns while flat")
# flat steps from log: 45-93, 131-186
for a in ["ETH","SOL","RAY"]:
    cs=[c["c"] for c in BASE[a]]
    for lo,hi in [(45,93),(131,186)]:
        best=max(cs[j]/cs[i]-1 for i in range(lo,hi) for j in range(i+1,min(hi,i+49)))
        print(a, lo, hi, f"best48={best*100:.2f}%")
print("--- asset total returns practice")
for a in ["ETH","SOL","RAY"]:
    cs=[c["c"] for c in BASE[a]]
    print(a, f"{cs[-1]/cs[0]-1:+.2%}", "maxDD", f"{max(1-cs[j]/max(cs[:j+1]) for j in range(len(cs)))*100:.2f}%")
