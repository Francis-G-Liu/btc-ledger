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
V["spike097"] = rep(src, "spikeFrac: 0.90", "spikeFrac: 0.97")
V["mSpike098"] = melt(rep(src, "spikeFrac: 0.90", "spikeFrac: 0.98"))
V["mSpike097"] = melt(V["spike097"])
s = melt(rep(src, "spikeFrac: 0.90", "spikeFrac: 0.98"))
s = rep(s, "if (mode === \"trend\" && leftover > 0.05 * eNum && leftover < 0.20 * eNum) {",
        "if (mode === \"trend\" && leftover > 0.05 * eNum && leftover < 0.25 * eNum) {")
V["mSpike098TU"] = s
s = melt(rep(src, "spikeFrac: 0.90", "spikeFrac: 0.98"))
s = rep(s, "return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);",
        "return doSell(a, me.r4 < 0 ? 1.0 : age < 28 ? 0.45 : PAR.rollFrac, E, gain);")
s = rep(s, "if (mode === \"trend\" && leftover > 0.05 * eNum && leftover < 0.20 * eNum) {",
        "if (mode === \"trend\" && leftover > 0.05 * eNum && leftover < 0.25 * eNum) {")
V["mSpike098Tier"] = s
for n, x in V.items():
    open(f"var30-{n}.ts", "w").write(x); print(n)
