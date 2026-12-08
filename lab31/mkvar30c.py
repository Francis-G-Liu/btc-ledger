import sys
src = open("../main.ts").read()
def rep(s, old, new, cnt=1):
    assert s.count(old) >= cnt, old[:80]
    return s.replace(old, new, cnt)
def melt(s):
    s = rep(s, "if (ps.fromDip && age >= PAR.rollAge && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < PAR.rollScore && !ps.ytrailTrimmed) {",
        "if (ps.fromDip && age >= PAR.rollAge && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < PAR.rollScore && !ps.ytrailTrimmed && !(sn && sn.avgR24 >= 0.03)) {")
    s = rep(s, "if (age >= 8 && gain < 0.01 && leaderExp < 0.55 && li.lk >= me.lk + PAR.rotGap",
        "if (age >= 8 && gain < 0.01 && sn.avgR24 < 0.03 && leaderExp < 0.55 && li.lk >= me.lk + PAR.rotGap")
    s = rep(s, "    // Breakeven lock: the round-trip condition must persist two steps, so a",
        "    if (!ps.fromDip && age >= 24 && ps.peakGain < 0.015 && gain < 0 && me.r12 < 0 && me.score < 0.8) return doSell(a, 1.0, E, gain); // stale pure-trend: never worked\n    // Breakeven lock: the round-trip condition must persist two steps, so a")
    s = rep(s, "spikeR4: 0.011", "spikeR4: 0.008")
    return s
V = {}
V["spike095"] = rep(src, "spikeFrac: 0.90", "spikeFrac: 0.95")
V["spike098"] = rep(src, "spikeFrac: 0.90", "spikeFrac: 0.98")
V["spike085"] = rep(src, "spikeFrac: 0.90", "spikeFrac: 0.85")
V["lock286"] = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {", "if (s >= 286 && gain > 0.015 && !ps.lockDone) {")
V["rollFull001"] = rep(src, "return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);",
                       "return doSell(a, me.r4 < 0.001 ? 1.0 : PAR.rollFrac, E, gain);")
V["rollFull002"] = rep(src, "return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);",
                       "return doSell(a, me.r4 < 0.002 ? 1.0 : PAR.rollFrac, E, gain);")
V["softTpR8014"] = rep(src, "softTpR8: 0.01736", "softTpR8: 0.014")
s = rep(src, "softTpHard: 0.02", "softTpHard: 0.022"); s = rep(s, "softTpR8: 0.01736", "softTpR8: 0.014")
V["softTpCombo"] = s
s = rep(src, "softTpHard: 0.02", "softTpHard: 0.024"); s = rep(s, "softTpR8: 0.01736", "softTpR8: 0.012")
V["softTpCombo2"] = s
# melt combos
V["mSpike095"] = melt(V["spike095"])
V["mRollFull001"] = melt(V["rollFull001"])
V["mSoftTpCombo"] = melt(V["softTpCombo"])
V["mSoftTpCombo2"] = melt(V["softTpCombo2"])
s = melt(V["spike095"]); s = rep(s, "return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);",
                       "return doSell(a, me.r4 < 0.001 ? 1.0 : PAR.rollFrac, E, gain);")
V["mSpikeRollFull"] = s
for n, x in V.items():
    open(f"var30-{n}.ts", "w").write(x); print(n)
