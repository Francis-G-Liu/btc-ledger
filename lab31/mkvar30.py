import sys
src = open("../main.ts").read()

def rep(s, old, new, cnt=1):
    assert s.count(old) >= cnt, old[:80]
    return s.replace(old, new, cnt)

V = {}

# A: rollover in melt regime
V["rollMeltBank"] = rep(src, "return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);",
                        "return doSell(a, me.r4 < 0 && !(sn && sn.avgR24 >= 0.03) ? 1.0 : PAR.rollFrac, E, gain);")
V["rollMeltSkip"] = rep(src, "if (ps.fromDip && age >= PAR.rollAge && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < PAR.rollScore && !ps.ytrailTrimmed) {",
                        "if (ps.fromDip && age >= PAR.rollAge && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < PAR.rollScore && !ps.ytrailTrimmed && !(sn && sn.avgR24 >= 0.03)) {")
V["rollMeltSkip25"] = rep(src, "if (ps.fromDip && age >= PAR.rollAge && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < PAR.rollScore && !ps.ytrailTrimmed) {",
                        "if (ps.fromDip && age >= PAR.rollAge && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < PAR.rollScore && !ps.ytrailTrimmed && !(sn && sn.avgR24 >= 0.025)) {")

# B: rotation gates
V["rotMeltGate"] = rep(src, "if (age >= 8 && gain < 0.01 && leaderExp < 0.55 && li.lk >= me.lk + PAR.rotGap",
                       "if (age >= 8 && gain < 0.01 && sn.avgR24 < 0.03 && leaderExp < 0.55 && li.lk >= me.lk + PAR.rotGap")
V["rotPeakGate"] = rep(src, "if (age >= 8 && gain < 0.01 && leaderExp < 0.55 && li.lk >= me.lk + PAR.rotGap",
                       "if (age >= 8 && gain < 0.01 && ps.peakGain < 0.01 && leaderExp < 0.55 && li.lk >= me.lk + PAR.rotGap")
V["rotAge16"] = rep(src, "if (age >= 8 && gain < 0.01 && leaderExp < 0.55 && li.lk >= me.lk + PAR.rotGap",
                    "if (age >= 16 && gain < 0.01 && leaderExp < 0.55 && li.lk >= me.lk + PAR.rotGap")

# C: stale pure-trend exit (non-dip-origin only)
for nm, age, pk in [("staleTrend24", 24, "0.015"), ("staleTrend20", 20, "0.015"), ("staleTrend28", 28, "0.012")]:
    V[nm] = rep(src, "    // Breakeven lock: the round-trip condition must persist two steps, so a",
f"""    if (!ps.fromDip && age >= {age} && ps.peakGain < {pk} && gain < 0 && me.r12 < 0 && me.score < 0.8) return doSell(a, 1.0, E, gain); // stale pure-trend: never worked
    // Breakeven lock: the round-trip condition must persist two steps, so a""")

# D: rollover re-arm needs material new peak gain
for nm, delta in [("rollRearm03", "0.003"), ("rollRearm05", "0.005")]:
    s = rep(src, "  beStreak: number; // consecutive steps the breakeven-lock condition held",
            "  beStreak: number; // consecutive steps the breakeven-lock condition held\n  rollPeakGain: number; // peak gain at the last rollover bank (re-arm spacing)")
    s = rep(s, "convBits: 0, beStreak: 0, trailStreak: 0, troughPx: open, reclaim: p.reclaim === true,",
            "convBits: 0, beStreak: 0, trailStreak: 0, rollPeakGain: 0, troughPx: open, reclaim: p.reclaim === true,")
    s = rep(s, "if (close >= ps.peakPx) { ps.peakPx = close; ps.pbArmed = true; ps.ytrailTrimmed = false; ps.trailTrimmed = false; ps.trailStreak = 0; }",
            "if (close >= ps.peakPx) { ps.peakPx = close; ps.pbArmed = true; ps.trailTrimmed = false; ps.trailStreak = 0; }")
    s = rep(s, "if (gain > ps.peakGain) ps.peakGain = gain;",
            f"if (gain > ps.peakGain) ps.peakGain = gain;\n  if (ps.peakGain >= ps.rollPeakGain + {delta}) ps.ytrailTrimmed = false;")
    s = rep(s, "      ps.ytrailTrimmed = true;\n      // Momentum merely fading: bank part.",
            "      ps.ytrailTrimmed = true;\n      ps.rollPeakGain = ps.peakGain;\n      // Momentum merely fading: bank part.")
    V[nm] = s

# F: pullback-depth adds
V["pbTiers6040"] = rep(src, "return doBuy(a, exp < 0.60 ? 0.55 : 0.35, E, \"trend\", 0);",
                       "return doBuy(a, exp < 0.60 ? 0.60 : 0.40, E, \"trend\", 0);")
V["pbCap90"] = rep(src, "if (gain > -0.025 && close < ps.peakPx * 0.985 && me.depth48 >= 0.006 && me.r2 > 0 && sn && sn.avgR48 > -0.02 && exp < 0.85) {",
                   "if (gain > -0.025 && close < ps.peakPx * 0.985 && me.depth48 >= 0.006 && me.r2 > 0 && sn && sn.avgR48 > -0.02 && exp < 0.90) {")
V["pbDepth004"] = rep(src, "me.depth48 >= 0.006 && me.r2 > 0", "me.depth48 >= 0.004 && me.r2 > 0")
V["pbDepth008"] = rep(src, "me.depth48 >= 0.006 && me.r2 > 0", "me.depth48 >= 0.008 && me.r2 > 0")

# G/H: basket & winner
V["basket065"] = rep(src, "basketFrac: 0.60", "basketFrac: 0.65")
V["basketCap90"] = rep(src, "basketCap: 0.85", "basketCap: 0.90")
V["basketScore07"] = rep(src, "basketScore: 0.8", "basketScore: 0.7")
V["winner020"] = rep(src, "winnerAdd: 0.16", "winnerAdd: 0.20")
V["meltAdd025"] = rep(src, "return doBuy(a, 0.20, E, \"trend\", 0);\n    }\n    // Winner adds also require",
                      "return doBuy(a, 0.25, E, \"trend\", 0);\n    }\n    // Winner adds also require")

# P: plateau rechecks
V["rollFrac035"] = rep(src, "rollFrac: 0.4", "rollFrac: 0.35")
V["rollFrac045"] = rep(src, "rollFrac: 0.4", "rollFrac: 0.45")
V["dipBase288"] = rep(src, "dipBase2: 85", "dipBase2: 88")
V["leg2045"] = rep(src, "leg2Frac: 0.40", "leg2Frac: 0.45")
V["leg2050"] = rep(src, "leg2Frac: 0.40", "leg2Frac: 0.50")
V["pbAdd065"] = rep(src, "pbAdd: 0.60514", "pbAdd: 0.65")
V["buyback045"] = rep(src, "buybackFrac: 0.37326", "buybackFrac: 0.45")
V["divFrac025"] = rep(src, "divFrac: 0.20861", "divFrac: 0.25")
V["thrustBase84"] = rep(src, "thrustBase: 78", "thrustBase: 84")
V["grindBase56"] = rep(src, "grindBase: 64", "grindBase: 56")
V["trailArm016"] = rep(src, "trailArm: 0.018", "trailArm: 0.016")
V["beFloor003"] = rep(src, "beFloor: 0.002", "beFloor: 0.003")
V["dipTpSoft014"] = rep(src, "dipTpSoft: 0.015", "dipTpSoft: 0.014")
V["lock284b"] = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {", "if (s >= 284 && gain > 0.012 && !ps.lockDone) {")
V["spikeStep266"] = rep(src, "spikeStep: 268", "spikeStep: 266")
V["conv2Gain002"] = rep(src, "sn.avgR12 > 0 && gain > 0.004;", "sn.avgR12 > 0 && gain > 0.002;")

names = sys.argv[1:] or list(V)
for n in names:
    open(f"var30-{n}.ts", "w").write(V[n])
    print(n)
