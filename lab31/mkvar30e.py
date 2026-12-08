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
    s = rep(s, "spikeFrac: 0.90", "spikeFrac: 0.98")
    return s
def tierAge(s): return rep(s, "return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);",
                           "return doSell(a, me.r4 < 0 ? 1.0 : age < 28 ? 0.45 : PAR.rollFrac, E, gain);")
def topUpCap70(s):
    s = rep(s, "if (mode === \"trend\" && leftover > 0.05 * eNum && leftover < 0.20 * eNum) {\n    spend += leftover - 0.03 * eNum;\n  }",
            "if (mode === \"trend\" && leftover > 0.05 * eNum && leftover < 0.25 * eNum) {\n    spend += Math.min(leftover - 0.03 * eNum, Math.max(0, 0.70 * eNum - spend));\n  }")
    return s
def topUp30(s): return rep(s, "leftover < 0.20 * eNum", "leftover < 0.30 * eNum")
V = {}
V["capA"] = topUpCap70(tierAge(melt(src)))
V["capB"] = topUpCap70(rep(melt(src), "rollFrac: 0.4", "rollFrac: 0.45"))
V["capC"] = topUp30(melt(src))
V["capD"] = rep(melt(src), "grindBase: 64", "grindBase: 56")
V["capE"] = topUpCap70(melt(src))
for n, x in V.items():
    open(f"var30-{n}.ts", "w").write(x); print(n)
