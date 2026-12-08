import sys, statistics; sys.path.insert(0,".")
from eval import BASE, MIR, PERTS, perturb
from sim import run_ts_bot
def sc(bot, tape): return round(run_ts_bot(bot, tape)["score"]*10**12)
def fin(bot, tape): 
    r=run_ts_bot(bot, tape); return r
H1120=[perturb(BASE,s) for s in range(11,21)]; H2130=[perturb(BASE,s) for s in range(21,31)]
_base=None
def base():
    global _base
    if _base is None:
        r=run_ts_bot("../main.ts",BASE)
        _base=dict(prac=round(r["score"]*10**12), fin=round(r["final"]*10**12), dd=r["dd"],
                   mir=sc("../main.ts",MIR),
                   p=[sc("../main.ts",PERTS[s]) for s in range(1,11)],
                   h1=[sc("../main.ts",t) for t in H1120], h2=[sc("../main.ts",t) for t in H2130])
    return _base
def evaluate(bot, label=""):
    B=base(); r=run_ts_bot(bot,BASE)
    res=dict(prac=round(r["score"]*10**12), fin=round(r["final"]*10**12), dd=r["dd"], tr=r["trades"],
             mir=sc(bot,MIR), p=[sc(bot,PERTS[s]) for s in range(1,11)],
             h1=[sc(bot,t) for t in H1120], h2=[sc(bot,t) for t in H2130])
    ok = res["prac"]>B["prac"] and res["fin"]>=B["fin"] and res["mir"]>=B["mir"] and min(res["p"])>=min(B["p"]) and min(res["h1"])>=min(B["h1"]) and min(res["h2"])>=min(B["h2"]) and res["dd"]<=0.02
    pd=" ".join(f"{(x-y)/1e12:+.4f}" for x,y in zip(res["p"],B["p"]))
    print(f"{label:24s} prac={res['prac']/1e12:.4f} fin={res['fin']/1e12:.4f} dd={res['dd']*100:.2f}% tr={res['tr']} mir={res['mir']/1e12:.4f} p110w={min(res['p'])/1e12:.4f} h1120w={min(res['h1'])/1e12:.4f} h2130w={min(res['h2'])/1e12:.4f} {'PASS' if ok else 'fail'} | pd {pd}",flush=True)
    res["pass"]=ok
    return res
if __name__=="__main__":
    evaluate(sys.argv[1], sys.argv[2] if len(sys.argv)>2 else "bot")
