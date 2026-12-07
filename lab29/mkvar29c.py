import sys
src = open("../main.ts").read()

def rep(s, old, new, cnt=1):
    assert old in s, old
    return s.replace(old, new, cnt)

def pbBig(s, a="0.50", b="0.30"):
    return rep(s, "return doBuy(a, exp < 0.60 ? 0.40 : 0.25, E, \"trend\", 0);",
               f"return doBuy(a, exp < 0.60 ? {a} : {b}, E, \"trend\", 0);")
def rollF(s, v):
    return rep(s, "rollFrac: 0.5", f"rollFrac: {v}")
def dipR12(s):
    return rep(s, "if (paused && myZ >= bestOtherZ && close <= me.emaS * 1.002 && sn.breadth <= 1 && me.score > -1.5 && me.sig <= PAR.dipSigMax",
               "if (paused && myZ >= bestOtherZ && me.r12 > -0.02 && close <= me.emaS * 1.002 && sn.breadth <= 1 && me.score > -1.5 && me.sig <= PAR.dipSigMax")
def bbDip(s):
    return rep(s, "    if (ps.trimmed && s - ps.trimStep >= 6 && s < Math.max(PAR.endgame, 252) && me.score >= 1.5 && me.r8 >= 0.02 && sn && sn.leader === a) {",
               "    if (ps.trimmed && s - ps.trimStep >= 6 && s < Math.max(PAR.endgame, 252) && me.score >= 1.5 && me.r8 >= 0.02 && close <= ps.peakPx * 0.99 && sn && sn.leader === a) {")
def meltL3(s):
    return rep(s, "return doBuy(a, PAR.winnerAdd, E, \"trend\", 0);",
               "return doBuy(a, sn.avgR24 >= 0.05 && me.score >= 1.0 ? 0.30 : PAR.winnerAdd, E, \"trend\", 0);")

V = {}
V["combo2"] = rollF(pbBig(src), "0.4")
V["combo3"] = bbDip(dipR12(rollF(pbBig(src), "0.4")))
V["combo4"] = meltL3(bbDip(dipR12(rollF(pbBig(src), "0.4"))))
V["meltL3"] = meltL3(src)
V["pbAdd55"] = pbBig(src, "0.55", "0.35")
V["pbAdd45"] = pbBig(src, "0.45", "0.28")
V["rollF035"] = rollF(src, "0.35")
V["rollF045"] = rollF(src, "0.45")
V["combo2r035"] = rollF(pbBig(src), "0.35")
V["combo2r045"] = rollF(pbBig(src), "0.45")
V["combo2pb55"] = rollF(pbBig(src, "0.55", "0.35"), "0.4")
# pbAdd depth gate loosened on combo3 base
V["combo3d004"] = rep(V["combo3"], "if (gain > -0.025 && close < ps.peakPx * 0.985 && me.depth48 >= 0.006 && me.r2 > 0 && sn && sn.avgR48 > -0.02 && exp < 0.75) {",
                      "if (gain > -0.025 && close < ps.peakPx * 0.985 && me.depth48 >= 0.004 && me.r2 > 0 && sn && sn.avgR48 > -0.02 && exp < 0.75) {")
# grind quality on combo3 base
V["combo3grind"] = rep(V["combo3"], "&& me.er32 >= PAR.grindEr && me.emaF > me.emaS && me.r12 >= 0 && !softBlock) {",
                       "&& me.er32 >= PAR.grindEr && me.emaF > me.emaS && me.r12 >= 0.004 && me.score >= 0.8 && !softBlock) {")

names = sys.argv[1:] or list(V)
for n in names:
    open(f"var29-{n}.ts", "w").write(V[n])
    print(n)
