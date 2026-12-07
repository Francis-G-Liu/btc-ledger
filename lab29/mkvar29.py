import sys
src = open("../main.ts").read()

def rep(s, old, new, cnt=1):
    assert s.count(old) >= cnt, old
    return s.replace(old, new, cnt)

V = {}

# 1-2 dip vol factor exponent
V["dipVf1"] = rep(src, "const vf = Math.max(PAR.dipVfFloor, Math.min(1.0, Math.sqrt(PAR.volRef / Math.max(me.sig, 0.0012))));",
                  "const vf = Math.max(PAR.dipVfFloor, Math.min(1.0, PAR.volRef / Math.max(me.sig, 0.0012)));")
V["dipVf075"] = rep(src, "const vf = Math.max(PAR.dipVfFloor, Math.min(1.0, Math.sqrt(PAR.volRef / Math.max(me.sig, 0.0012))));",
                  "const vf = Math.max(PAR.dipVfFloor, Math.min(1.0, Math.pow(PAR.volRef / Math.max(me.sig, 0.0012), 0.75)));")
# 3 dip r12 gate
V["dipR12"] = rep(src, "if (paused && myZ >= bestOtherZ && close <= me.emaS * 1.002 && sn.breadth <= 1 && me.score > -1.5 && me.sig <= PAR.dipSigMax",
                  "if (paused && myZ >= bestOtherZ && me.r12 > -0.02 && close <= me.emaS * 1.002 && sn.breadth <= 1 && me.score > -1.5 && me.sig <= PAR.dipSigMax")
# 5-7 grind quality
V["grindR12"] = rep(src, "&& me.er32 >= PAR.grindEr && me.emaF > me.emaS && me.r12 >= 0 && !softBlock) {",
                    "&& me.er32 >= PAR.grindEr && me.emaF > me.emaS && me.r12 >= 0.004 && !softBlock) {")
V["grindEr"] = rep(src, "grindEr: 0.32", "grindEr: 0.36")
V["grindScore"] = rep(src, "&& me.er32 >= PAR.grindEr && me.emaF > me.emaS && me.r12 >= 0 && !softBlock) {",
                    "&& me.er32 >= PAR.grindEr && me.emaF > me.emaS && me.r12 >= 0 && me.score >= 0.8 && !softBlock) {")
# 8-9 rollover full-exit confirmation
V["rollR4"] = rep(src, "return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);",
                  "return doSell(a, me.r4 < -0.003 ? 1.0 : PAR.rollFrac, E, gain);")
V["rollScore"] = rep(src, "return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);",
                  "return doSell(a, me.r4 < 0 && me.score < 1.0 ? 1.0 : PAR.rollFrac, E, gain);")
# 10 stale trend exit (insert before breakeven lock comment)
V["staleTrend"] = rep(src, "    // Breakeven lock: the round-trip condition must persist two steps, so a",
"""    if (age >= 24 && ps.peakGain < 0.015 && gain < 0 && me.r12 < 0 && me.score < 0.8) return doSell(a, 1.0, E, gain); // stale: never worked
    // Breakeven lock: the round-trip condition must persist two steps, so a""")
# 11-12 strong buyback
V["bbOff"] = rep(src, "    if (ps.trimmed && s - ps.trimStep >= 6 && s < Math.max(PAR.endgame, 252) && me.score >= 1.5 && me.r8 >= 0.02 && sn && sn.leader === a) {",
                 "    if (false && ps.trimmed && s - ps.trimStep >= 6 && s < Math.max(PAR.endgame, 252) && me.score >= 1.5 && me.r8 >= 0.02 && sn && sn.leader === a) {")
V["bbDip"] = rep(src, "    if (ps.trimmed && s - ps.trimStep >= 6 && s < Math.max(PAR.endgame, 252) && me.score >= 1.5 && me.r8 >= 0.02 && sn && sn.leader === a) {",
                 "    if (ps.trimmed && s - ps.trimStep >= 6 && s < Math.max(PAR.endgame, 252) && me.score >= 1.5 && me.r8 >= 0.02 && close <= ps.peakPx * 0.99 && sn && sn.leader === a) {")
# 13-14 dip profit targets
V["softTp024"] = rep(src, "softTpHard: 0.02", "softTpHard: 0.024")
V["dipTp028"] = rep(src, "dipTp: 0.024", "dipTp: 0.028")
V["dipTp026"] = rep(src, "dipTp: 0.024", "dipTp: 0.026")
# 15 trough break
V["trough994"] = rep(src, "smooth < ps.troughPx * 0.992", "smooth < ps.troughPx * 0.994")
# 16 dip cooldown
V["dipCool64"] = rep(src, "if (dipStreak >= 2) dipCoolUntil = s + 48;", "if (dipStreak >= 2) dipCoolUntil = s + 64;")
# 19 dd guard
V["ddGuard025"] = rep(src, "ddGuard: 0.03", "ddGuard: 0.025")
# 20 trail
V["trail22"] = rep(src, "trailSig: 2.4", "trailSig: 2.2")
# 21 beArm
V["beArm012"] = rep(src, "beArm: 0.015", "beArm: 0.012")
# 25 lock-in
V["lock284"] = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {", "if (s >= 284 && gain > 0.012 && !ps.lockDone) {")
# 26 spike frac
V["spike080"] = rep(src, "spikeFrac: 0.90", "spikeFrac: 0.80")
V["spike095"] = rep(src, "spikeFrac: 0.90", "spikeFrac: 0.95")
# 23 basket idio sizing
V["basketIdio"] = rep(src, "return doBuy(a, PAR.basketFrac * riskScale(s), E, \"trend\", 0);",
                      "return doBuy(a, PAR.basketFrac * (me.r8 < sn.avgR8 ? 0.8 : 1.0) * riskScale(s), E, \"trend\", 0);")
# 24 loss-streak quality gate for trend entries: wrap thrust/birth/grind via softBlock-like flag
V["riskGate"] = rep(src, "  const softBlock = dd > 0.03;",
"""  const softBlock = dd > 0.03;
  const lossGate = riskScale(s) <= 0.30 && me.score < 1.2;""")
V["riskGate"] = rep(V["riskGate"], "  if (sn.leader === a && thrust && sn.avgR24 >= 0.012 && me.er32 >= 0.30 && me.r8 >= PAR.thrustR8 && me.score >= PAR.thrustScore) {",
"  if (!lossGate && sn.leader === a && thrust && sn.avgR24 >= 0.012 && me.er32 >= 0.30 && me.r8 >= PAR.thrustR8 && me.score >= PAR.thrustScore) {")
V["riskGate"] = rep(V["riskGate"], "      && me.score >= PAR.birthScore && !softBlock) {",
"      && me.score >= PAR.birthScore && !softBlock && !lossGate) {")
V["riskGate"] = rep(V["riskGate"], "      && me.er32 >= PAR.grindEr && me.emaF > me.emaS && me.r12 >= 0 && !softBlock) {",
"      && me.er32 >= PAR.grindEr && me.emaF > me.emaS && me.r12 >= 0 && !softBlock && !lossGate) {")

names = sys.argv[1:] or list(V)
for n in names:
    open(f"var29-{n}.ts", "w").write(V[n])
    print(n)
