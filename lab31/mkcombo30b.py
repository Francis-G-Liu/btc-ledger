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

def topUp25(s): return rep(s, "if (mode === \"trend\" && leftover > 0.05 * eNum && leftover < 0.20 * eNum) {",
                           "if (mode === \"trend\" && leftover > 0.05 * eNum && leftover < 0.25 * eNum) {")
def topUp30(s): return rep(s, "if (mode === \"trend\" && leftover > 0.05 * eNum && leftover < 0.20 * eNum) {",
                           "if (mode === \"trend\" && leftover > 0.05 * eNum && leftover < 0.30 * eNum) {")
def rollFrac045(s): return rep(s, "rollFrac: 0.4", "rollFrac: 0.45")
def rollTierAge(s): return rep(s, "return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);",
                               "return doSell(a, me.r4 < 0 ? 1.0 : age < 28 ? 0.45 : PAR.rollFrac, E, gain);")
def rollTierAge50(s): return rep(s, "return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);",
                                 "return doSell(a, me.r4 < 0 ? 1.0 : age < 28 ? 0.50 : PAR.rollFrac, E, gain);")
def rollTierGainLow(s): return rep(s, "return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);",
                                   "return doSell(a, me.r4 < 0 ? 1.0 : gain < 0.015 ? 0.45 : PAR.rollFrac, E, gain);")

C = {}
C["topUp25"] = topUp25(src)
C["topUp30"] = topUp30(src)
C["meltBase"] = melt(src)
C["cA"] = melt(topUp25(rollFrac045(src)))          # melt + 45 + topUp25
C["cB"] = melt(topUp25(rollTierAge(src)))           # melt + tierAge45 + topUp25
C["cC"] = melt(rollTierAge(src))                    # melt + tierAge45
C["cD"] = melt(topUp25(rollTierGainLow(src)))       # melt + tierGainLow + topUp25
C["cE"] = melt(topUp25(rollTierAge50(src)))         # melt + tierAge50 + topUp25
C["cF"] = melt(topUp30(rollFrac045(src)))           # melt + 45 + topUp30
C["cG"] = topUp25(rollFrac045(src))                 # 45 + topUp25 (no melt)
for n, s in C.items():
    open(f"var30-{n}.ts", "w").write(s); print(n)
