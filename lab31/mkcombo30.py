import sys
src = open("../main.ts").read()
def rep(s, old, new, cnt=1):
    assert s.count(old) >= cnt, old[:80]
    return s.replace(old, new, cnt)

def rollFrac045(s): return rep(s, "rollFrac: 0.4", "rollFrac: 0.45")
def rollFrac042(s): return rep(s, "rollFrac: 0.4", "rollFrac: 0.42")
def rollMeltSkip(s): return rep(s, "if (ps.fromDip && age >= PAR.rollAge && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < PAR.rollScore && !ps.ytrailTrimmed) {",
    "if (ps.fromDip && age >= PAR.rollAge && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < PAR.rollScore && !ps.ytrailTrimmed && !(sn && sn.avgR24 >= 0.03)) {")
def rotMeltGate(s): return rep(s, "if (age >= 8 && gain < 0.01 && leaderExp < 0.55 && li.lk >= me.lk + PAR.rotGap",
    "if (age >= 8 && gain < 0.01 && sn.avgR24 < 0.03 && leaderExp < 0.55 && li.lk >= me.lk + PAR.rotGap")
def rotPeakGate(s): return rep(s, "if (age >= 8 && gain < 0.01 && leaderExp < 0.55 && li.lk >= me.lk + PAR.rotGap",
    "if (age >= 8 && gain < 0.01 && ps.peakGain < 0.01 && leaderExp < 0.55 && li.lk >= me.lk + PAR.rotGap")
def stale24(s): return rep(s, "    // Breakeven lock: the round-trip condition must persist two steps, so a",
    "    if (!ps.fromDip && age >= 24 && ps.peakGain < 0.015 && gain < 0 && me.r12 < 0 && me.score < 0.8) return doSell(a, 1.0, E, gain); // stale pure-trend: never worked\n    // Breakeven lock: the round-trip condition must persist two steps, so a")
def meltAdd025(s): return rep(s, "return doBuy(a, 0.20, E, \"trend\", 0);\n    }\n    // Winner adds also require",
    "return doBuy(a, 0.25, E, \"trend\", 0);\n    }\n    // Winner adds also require")
def spikeR4008(s): return rep(s, "spikeR4: 0.011", "spikeR4: 0.008")
def rollScore13(s): return rep(s, "rollScore: 1.4", "rollScore: 1.3")
def dipBase288(s): return rep(s, "dipBase2: 85", "dipBase2: 88")
def grindBase56(s): return rep(s, "grindBase: 64", "grindBase: 56")

C = {}
C["combo1"] = rotMeltGate(rollMeltSkip(rollFrac045(src)))
C["combo2"] = stale24(C["combo1"])
C["combo3"] = spikeR4008(C["combo2"])
C["combo4"] = meltAdd025(C["combo3"])
C["combo5"] = rotPeakGate(rollMeltSkip(rollFrac045(src)))
C["combo6"] = stale24(spikeR4008(C["combo5"]))
C["combo7"] = rollScore13(C["combo3"])
C["combo8"] = dipBase288(C["combo3"])
C["combo9"] = grindBase56(C["combo3"])
C["combo10"] = rotMeltGate(rollMeltSkip(rollFrac042(src)))
for n, s in C.items():
    open(f"var30-{n}.ts", "w").write(s); print(n)
