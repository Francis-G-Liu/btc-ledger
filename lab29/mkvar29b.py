import sys
src = open("../main.ts").read()

def rep(s, old, new, cnt=1):
    assert old in s, old
    return s.replace(old, new, cnt)

def add_staging(s, sites):
    # Pos fields
    s = rep(s, "  dipIntended: number; // v26: intended full dip size before tranche split (0 = unstaged)",
"""  dipIntended: number; // v26: intended full dip size before tranche split (0 = unstaged)
  stagedIntended: number; // v29: intended full trend size before tranche split (0 = unstaged)
  stagedDone: boolean; // v29: trend top-up tranche already bought""")
    # Pending buy field
    s = rep(s, '| { kind: "buy"; spend: bigint; mode: "trend" | "dip"; entryDepth: number; sig: number; reclaim?: boolean; dipIntended?: number; dipTrigPx?: number }',
'| { kind: "buy"; spend: bigint; mode: "trend" | "dip"; entryDepth: number; sig: number; reclaim?: boolean; dipIntended?: number; dipTrigPx?: number; stagedIntended?: number }')
    # doBuy signature + pending store
    s = rep(s, 'function doBuy(a: string, frac: number, E: bigint, mode: "trend" | "dip", entryDepth: number, reclaim = false, dipIntended = 0, dipTrigPx = 0): Decision {',
'function doBuy(a: string, frac: number, E: bigint, mode: "trend" | "dip", entryDepth: number, reclaim = false, dipIntended = 0, dipTrigPx = 0, stagedIntended = 0): Decision {')
    s = rep(s, 'pending[a] = { kind: "buy", spend: spend2, mode, entryDepth, sig: ind(a).sig, reclaim, dipIntended, dipTrigPx };',
'pending[a] = { kind: "buy", spend: spend2, mode, entryDepth, sig: ind(a).sig, reclaim, dipIntended, dipTrigPx, stagedIntended };')
    # applyFill new pos
    s = rep(s, "dipIntended: p.dipIntended ?? 0, dipTrigPx: p.dipTrigPx ?? 0, dipTopped: (p.dipIntended ?? 0) <= 0,",
"dipIntended: p.dipIntended ?? 0, dipTrigPx: p.dipTrigPx ?? 0, dipTopped: (p.dipIntended ?? 0) <= 0,\n          stagedIntended: p.stagedIntended ?? 0, stagedDone: (p.stagedIntended ?? 0) <= 0,")
    # top-up check at start of Adds section
    s = rep(s, "  const exp = eNum > 0 ? Number((ps.qty * BigInt(Math.round(close))) / P) / eNum : 0;",
"""  // v29 staged trend top-up: complete the intended size once price has
  // reclaimed the entry on strength, or once the base has held 12 steps
  // without breaking down, while the common factor is not falling.
  if (!ps.stagedDone && ps.stagedIntended > 0 && s < 280 && !(ps.reclaim && age < 16 && gain < 0.03)) {
    const strength = age >= 2 && age <= 24 && gain > -0.008 && close >= ps.entryPx * 1.001 && me.score >= 0.6 && sn !== null && sn.avgR24 > 0;
    const baseHeld = age >= 12 && age <= 24 && gain > -0.008 && sn !== null && sn.avgR24 > 0;
    if (strength || baseHeld) {
      const expNow = eNum > 0 ? Number((ps.qty * BigInt(Math.round(close))) / P) / eNum : 0;
      const rest = ps.stagedIntended - expNow;
      ps.stagedDone = true;
      if (rest >= 0.20) return doBuy(a, rest, E, "trend", 0);
    } else if (age > 24) {
      ps.stagedDone = true;
    }
  }
  const exp = eNum > 0 ? Number((ps.qty * BigInt(Math.round(close))) / P) / eNum : 0;""")
    if "basket" in sites:
        s = rep(s, 'return doBuy(a, PAR.basketFrac * riskScale(s), E, "trend", 0);',
'''const bf = PAR.basketFrac * riskScale(s);
      if (me.score < 1.2) return doBuy(a, bf * 0.55, E, "trend", 0, false, 0, 0, bf);
      return doBuy(a, bf, E, "trend", 0);''')
    if "tb" in sites:
        s = rep(s, 'if (!(softBlock && me.score < 1.5)) return doBuy(a, PAR.tbFrac * scale, E, "trend", 0);',
'''if (!(softBlock && me.score < 1.5)) {
      const tf = PAR.tbFrac * scale;
      if (me.score < 1.2) return doBuy(a, tf * 0.55, E, "trend", 0, false, 0, 0, tf);
      return doBuy(a, tf, E, "trend", 0);
    }''')
    if "thrust" in sites:
        s = rep(s, 'if (!(softBlock && me.score < 1.5)) return doBuy(a, volSize(PAR.thrustBase, me.sig) * scale, E, "trend", 0);',
'''if (!(softBlock && me.score < 1.5)) {
      const tf2 = volSize(PAR.thrustBase, me.sig) * scale;
      if (me.score < 1.2) return doBuy(a, tf2 * 0.55, E, "trend", 0, false, 0, 0, tf2);
      return doBuy(a, tf2, E, "trend", 0);
    }''')
    if "birth" in sites:
        s = rep(s, 'return doBuy(a, volSize(PAR.birthBase, me.sig) * scale, E, "trend", 0);',
'''const bf2 = volSize(PAR.birthBase, me.sig) * scale;
    if (me.score < 1.2) return doBuy(a, bf2 * 0.55, E, "trend", 0, false, 0, 0, bf2);
    return doBuy(a, bf2, E, "trend", 0);''')
    if "grind" in sites:
        s = rep(s, 'return doBuy(a, volSize(PAR.grindBase, me.sig) * scale, E, "trend", 0);',
'''const gf = volSize(PAR.grindBase, me.sig) * scale;
    if (me.score < 1.2) return doBuy(a, gf * 0.55, E, "trend", 0, false, 0, 0, gf);
    return doBuy(a, gf, E, "trend", 0);''')
    return s

V = {}
V["stageBasket"] = add_staging(src, {"basket"})
V["stageTrend"] = add_staging(src, {"basket", "tb", "thrust", "birth", "grind"})
V["stageGrind"] = add_staging(src, {"grind"})

V["meltLeader"] = rep(src, "return doBuy(a, PAR.winnerAdd, E, \"trend\", 0);",
"return doBuy(a, sn.avgR24 >= 0.05 && sn.leader === a ? 0.30 : PAR.winnerAdd, E, \"trend\", 0);")
V["meltLeader2"] = rep(src, "return doBuy(a, 0.20, E, \"trend\", 0);\n    }\n    // Winner adds also require",
"return doBuy(a, sn.avgR24 >= 0.05 ? 0.32 : 0.20, E, \"trend\", 0);\n    }\n    // Winner adds also require")
V["pbAddBig"] = rep(src, "return doBuy(a, exp < 0.60 ? 0.40 : 0.25, E, \"trend\", 0);",
"return doBuy(a, exp < 0.60 ? 0.50 : 0.30, E, \"trend\", 0);")
V["rollFrac04"] = rep(src, "rollFrac: 0.5", "rollFrac: 0.4")
V["rollFrac06"] = rep(src, "rollFrac: 0.5", "rollFrac: 0.6")
V["lockThr012"] = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {", "if (s >= 285 && gain > 0.012 && !ps.lockDone) {")
V["lockStep284"] = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {", "if (s >= 284 && gain > 0.015 && !ps.lockDone) {")
V["spikeStep266"] = rep(src, "spikeStep: 268", "spikeStep: 266")
V["spikeR4009"] = rep(src, "spikeR4: 0.011", "spikeR4: 0.009")

# combo of batch-1 keepers
c = rep(src, "if (paused && myZ >= bestOtherZ && close <= me.emaS * 1.002 && sn.breadth <= 1 && me.score > -1.5 && me.sig <= PAR.dipSigMax",
        "if (paused && myZ >= bestOtherZ && me.r12 > -0.02 && close <= me.emaS * 1.002 && sn.breadth <= 1 && me.score > -1.5 && me.sig <= PAR.dipSigMax")
c = rep(c, "    if (ps.trimmed && s - ps.trimStep >= 6 && s < Math.max(PAR.endgame, 252) && me.score >= 1.5 && me.r8 >= 0.02 && sn && sn.leader === a) {",
        "    if (ps.trimmed && s - ps.trimStep >= 6 && s < Math.max(PAR.endgame, 252) && me.score >= 1.5 && me.r8 >= 0.02 && close <= ps.peakPx * 0.99 && sn && sn.leader === a) {")
V["combo1"] = c

names = sys.argv[1:] or list(V)
for n in names:
    open(f"var29-{n}.ts", "w").write(V[n])
    print(n)
