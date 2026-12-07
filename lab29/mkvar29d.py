import sys
src = open("../main.ts").read()

def rep(s, old, new, cnt=1):
    assert old in s, old
    return s.replace(old, new, cnt)

def pbBig(s, a="0.50", b="0.30", tier="0.60"):
    return rep(s, "return doBuy(a, exp < 0.60 ? 0.40 : 0.25, E, \"trend\", 0);",
               f"return doBuy(a, exp < {tier} ? {a} : {b}, E, \"trend\", 0);")
def rollF(s, v):
    return rep(s, "rollFrac: 0.5", f"rollFrac: {v}")
def dipR12(s):
    return rep(s, "if (paused && myZ >= bestOtherZ && close <= me.emaS * 1.002 && sn.breadth <= 1 && me.score > -1.5 && me.sig <= PAR.dipSigMax",
               "if (paused && myZ >= bestOtherZ && me.r12 > -0.02 && close <= me.emaS * 1.002 && sn.breadth <= 1 && me.score > -1.5 && me.sig <= PAR.dipSigMax")
def bbDip(s):
    return rep(s, "    if (ps.trimmed && s - ps.trimStep >= 6 && s < Math.max(PAR.endgame, 252) && me.score >= 1.5 && me.r8 >= 0.02 && sn && sn.leader === a) {",
               "    if (ps.trimmed && s - ps.trimStep >= 6 && s < Math.max(PAR.endgame, 252) && me.score >= 1.5 && me.r8 >= 0.02 && close <= ps.peakPx * 0.99 && sn && sn.leader === a) {")
def pbCap(s, cap):
    return rep(s, "if (gain > -0.025 && close < ps.peakPx * 0.985 && me.depth48 >= 0.006 && me.r2 > 0 && sn && sn.avgR48 > -0.02 && exp < 0.75) {",
               f"if (gain > -0.025 && close < ps.peakPx * 0.985 && me.depth48 >= 0.006 && me.r2 > 0 && sn && sn.avgR48 > -0.02 && exp < {cap}) {{")

def combo3(s, roll="0.4"):
    return bbDip(dipR12(rollF(pbBig(s), roll)))

V = {}
V["combo3cap085"] = pbCap(combo3(src), "0.85")
V["combo3cap090"] = pbCap(combo3(src), "0.90")
V["combo3r045"] = combo3(src, "0.45")
V["combo3pbTier"] = bbDip(dipR12(rollF(pbBig(src, tier="0.55"), "0.4")))
V["combo3grindR12"] = rep(combo3(src), "&& me.er32 >= PAR.grindEr && me.emaF > me.emaS && me.r12 >= 0 && !softBlock) {",
                          "&& me.er32 >= PAR.grindEr && me.emaF > me.emaS && me.r12 >= 0.002 && !softBlock) {")
V["combo3cap085grindR12"] = rep(V["combo3cap085"], "&& me.er32 >= PAR.grindEr && me.emaF > me.emaS && me.r12 >= 0 && !softBlock) {",
                          "&& me.er32 >= PAR.grindEr && me.emaF > me.emaS && me.r12 >= 0.002 && !softBlock) {")
# pbBig without rollF change + dipR12 + bbDip (isolate rollF interaction)
V["combo5"] = bbDip(dipR12(pbBig(src)))
# rollF04 + dipR12 + bbDip without pbBig
V["combo6"] = bbDip(dipR12(rollF(src, "0.4")))

names = sys.argv[1:] or list(V)
for n in names:
    open(f"var29-{n}.ts", "w").write(V[n])
    print(n)
