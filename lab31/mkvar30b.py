import sys
src = open("../main.ts").read()
def rep(s, old, new, cnt=1):
    assert s.count(old) >= cnt, old[:80]
    return s.replace(old, new, cnt)
V = {}
V["rollFrac042"] = rep(src, "rollFrac: 0.4", "rollFrac: 0.42")
V["rollFrac048"] = rep(src, "rollFrac: 0.4", "rollFrac: 0.48")
V["rollFrac050"] = rep(src, "rollFrac: 0.4", "rollFrac: 0.50")
V["lockThr018"] = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {", "if (s >= 285 && gain > 0.018 && !ps.lockDone) {")
V["lockThr020"] = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {", "if (s >= 285 && gain > 0.020 && !ps.lockDone) {")
V["lockOff"] = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {", "if (false && s >= 285 && gain > 0.015 && !ps.lockDone) {")
V["softTpHard022"] = rep(src, "softTpHard: 0.02", "softTpHard: 0.022")
V["softTpHard024"] = rep(src, "softTpHard: 0.02", "softTpHard: 0.024")
V["divR8015"] = rep(src, "divR8: 0.018", "divR8: 0.015")
V["divScore10"] = rep(src, "divScore: 1.1", "divScore: 1.0")
V["rollAge18"] = rep(src, "rollAge: 20", "rollAge: 18")
V["rollScore13"] = rep(src, "rollScore: 1.4", "rollScore: 1.3")
V["rollScore12"] = rep(src, "rollScore: 1.4", "rollScore: 1.2")
V["pbDepth0975"] = rep(src, "pbDepth: 0.982", "pbDepth: 0.975")
V["spikeGain016"] = rep(src, "spikeGain: 0.01906", "spikeGain: 0.016")
V["spikeR4008"] = rep(src, "spikeR4: 0.011", "spikeR4: 0.008")
V["dipR12Gate018"] = rep(src, "me.r12 > -0.02 && close <= me.emaS", "me.r12 > -0.018 && close <= me.emaS")
V["dipR12Gate022"] = rep(src, "me.r12 > -0.02 && close <= me.emaS", "me.r12 > -0.022 && close <= me.emaS")
V["stageFrac050"] = rep(src, "return doBuy(a, intended * 0.55, E, \"dip\", arm.depth, false, intended, close);",
                        "return doBuy(a, intended * 0.50, E, \"dip\", arm.depth, false, intended, close);")
V["stageFrac060"] = rep(src, "return doBuy(a, intended * 0.55, E, \"dip\", arm.depth, false, intended, close);",
                        "return doBuy(a, intended * 0.60, E, \"dip\", arm.depth, false, intended, close);")
V["stageGate01"] = rep(src, "if (me.score > -0.2) return doBuy(a, intended * 0.55", "if (me.score > -0.1) return doBuy(a, intended * 0.55")
V["topupTrig1000"] = rep(src, "close >= ps.entryPx * 1.001", "close >= ps.entryPx * 1.000")
V["topupAge10"] = rep(src, "if (!ps.dipTopped && age >= 12 && gain > -0.008", "if (!ps.dipTopped && age >= 10 && gain > -0.008")
V["extGain040"] = rep(src, "extGain: 0.045", "extGain: 0.040")
V["paraStretch021"] = rep(src, "stretch > 0.023 || me.r4 > 0.038", "stretch > 0.021 || me.r4 > 0.035")
V["paraStretch025"] = rep(src, "stretch > 0.023 || me.r4 > 0.038", "stretch > 0.025 || me.r4 > 0.040")
names = sys.argv[1:] or list(V)
for n in names:
    open(f"var30-{n}.ts", "w").write(V[n]); print(n)
