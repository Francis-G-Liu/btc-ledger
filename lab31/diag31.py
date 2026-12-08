import sys; sys.path.insert(0,".")
from sim import run_ts_bot
from eval import BASE, MIR, PERTS, perturb
P=10**12
def show(bot, tape, label):
    r = run_ts_bot(bot, tape)
    print(f"== {label} score={r['score']:.6f} fin={r['final']:.6f} dd={r['dd']*100:.3f}% tr={r['trades']} rej={r['rejected']}")
    eq=r["equity"]
    peak=eq[0]; pi=0; worst=(0,0,0)
    for i,e in enumerate(eq):
        if e>peak: peak=e; pi=i
        d=1-e/peak
        if d>worst[0]: worst=(d,pi,i)
    print(f"   worst dd {worst[0]*100:.3f}% peak@{worst[1]} trough@{worst[2]} eq_peak={eq[worst[1]]/P:.4f} eq_trough={eq[worst[2]]/P:.4f}")
    for (s,a,kind,amt,op) in r["log"]:
        print(f"   step{s:3d} {a} {kind:4s} amt={amt} px={op}")
    return r
if __name__=="__main__":
    bot=sys.argv[1] if len(sys.argv)>1 else "../main.ts"
    show(bot, BASE, "practice")
    show(bot, MIR, "mirror")
    # worst pert seed
    sc={s:run_ts_bot(bot,PERTS[s])["score"] for s in range(1,11)}
    w=min(sc,key=sc.get); print("pert scores", {k:round(v,4) for k,v in sc.items()}, "worst", w)
    show(bot, PERTS[w], f"pert{w}")
    for lo,hi in [(11,20),(21,30)]:
        sc2={s:run_ts_bot(bot,perturb(BASE,s))["score"] for s in range(lo,hi+1)}
        w2=min(sc2,key=sc2.get); print(f"hold{lo}-{hi}", {k:round(v,4) for k,v in sc2.items()}, "worst", w2)
        show(bot, perturb(BASE,w2), f"hold{w2}")
