import pathlib
src = pathlib.Path("../main.ts").read_text()
def rep(s, old, new, n=1):
    assert s.count(old) >= n, f"NOT FOUND: {old[:80]}"
    return s.replace(old, new, n)

def body_plumbing(s):
    s = rep(s, "function entries(a: string, s: number, close: number, me: Ind, sn: Snap | null, E: bigint, eNum: number, dd: number): Decision {",
               "function entries(a: string, s: number, close: number, open: number, me: Ind, sn: Snap | null, E: bigint, eNum: number, dd: number): Decision {")
    s = rep(s, "return entries(a, s, close, me, snap, E, eNum, dd);",
               "return entries(a, s, close, open, me, snap, E, eNum, dd);")
    return s

V = {}
# 1 bodyLeg: basket + tb + trim-funded legs need up-body candle
s = body_plumbing(src)
s = rep(s, "if (sn.full && sn.avgR4 >= 0.007 && sn.avgR12 >= 0.002 && sn.breadth >= 2 && sn.avgR24 >= 0.015",
           "if (close > open && sn.full && sn.avgR4 >= 0.007 && sn.avgR12 >= 0.002 && sn.breadth >= 2 && sn.avgR24 >= 0.015")
s = rep(s, "if (anyTrimmed && sn.full && me.score >= 1.2 && me.r8 >= 0.025",
           "if (close > open && anyTrimmed && sn.full && me.score >= 1.2 && me.r8 >= 0.025")
s = rep(s, "if (anyTrimmed && sn.full && me.score >= 1.0 && me.r8 >= 0.018",
           "if (close > open && anyTrimmed && sn.full && me.score >= 1.0 && me.r8 >= 0.018")
s = rep(s, "if (thrust && sn.avgR24 >= 0.02 && me.score >= PAR.basketScore && me.r8 >= PAR.basketR8) {",
           "if (close > open && thrust && sn.avgR24 >= 0.02 && me.score >= PAR.basketScore && me.r8 >= PAR.basketR8) {")
V["bodyLeg"] = s
# 2 bodyTrend: all trend entries need up-body
s = body_plumbing(src)
s = rep(s, "if (sn.full && sn.leader === a && s - rotFlagStep <= 3 && rotFlagFrom !== a && me.score >= 0.7) {",
           "if (close > open && sn.full && sn.leader === a && s - rotFlagStep <= 3 && rotFlagFrom !== a && me.score >= 0.7) {")
s = rep(s, "if (sn.full && s < Math.max(PAR.endgame, 252) - 16 && s - le.step > 0",
           "if (close > open && sn.full && s < Math.max(PAR.endgame, 252) - 16 && s - le.step > 0")
s = rep(s, "if (thrust && sn.avgR24 >= 0.02 && me.score >= PAR.basketScore && me.r8 >= PAR.basketR8) {",
           "if (close > open && thrust && sn.avgR24 >= 0.02 && me.score >= PAR.basketScore && me.r8 >= PAR.basketR8) {")
s = rep(s, "if (sn.leader === a && thrust && sn.avgR24 >= 0.012",
           "if (close > open && sn.leader === a && thrust && sn.avgR24 >= 0.012")
s = rep(s, "if (sn.full && sn.leader === a && me.emaF > me.emaS && close > me.emaF",
           "if (close > open && sn.full && sn.leader === a && me.emaF > me.emaS && close > me.emaF")
s = rep(s, "if (sn.full && sn.leader === a && me.r24 >= PAR.grindR24",
           "if (close > open && sn.full && sn.leader === a && me.r24 >= PAR.grindR24")
s = rep(s, "if (sn.full && sn.avgR4 >= 0.007 && sn.avgR12 >= 0.002 && sn.breadth >= 2 && sn.avgR24 >= 0.015",
           "if (close > open && sn.full && sn.avgR4 >= 0.007 && sn.avgR12 >= 0.002 && sn.breadth >= 2 && sn.avgR24 >= 0.015")
s = rep(s, "if (anyTrimmed && sn.full && me.score >= 1.2 && me.r8 >= 0.025",
           "if (close > open && anyTrimmed && sn.full && me.score >= 1.2 && me.r8 >= 0.025")
s = rep(s, "if (anyTrimmed && sn.full && me.score >= 1.0 && me.r8 >= 0.018",
           "if (close > open && anyTrimmed && sn.full && me.score >= 1.0 && me.r8 >= 0.018")
V["bodyTrend"] = s
# 3 bodyDip: dip entries need up-body
s = body_plumbing(src)
s = rep(s, "if (paused && myZ >= bestOtherZ && me.r12 > -0.02",
           "if (close > open && paused && myZ >= bestOtherZ && me.r12 > -0.02")
s = rep(s, "if (paused2 && (sn.breadth <= 1",
           "if (close > open && paused2 && (sn.breadth <= 1")
V["bodyDip"] = s
# 4 lockFade
s = src
s = rep(s, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {",
           "if (s >= 285 && gain > 0.012 && (gain > 0.015 || close < ps.peakPx * 0.997 || me.r4 < 0) && !ps.lockDone) {")
V["lockFade"] = s
# 5/6 spike earlier
V["spike264"] = rep(src, "spikeStep: 268,", "spikeStep: 264,")
V["spike266"] = rep(src, "spikeStep: 268,", "spikeStep: 266,")
# 7 pbTier
s = src
s = rep(s, "if (gain > -0.025 && close < ps.peakPx * 0.985 && me.depth48 >= 0.006 && me.r2 > 0 && sn && sn.avgR48 > -0.02 && exp < 0.85) {\n      return doBuy(a, exp < 0.60 ? 0.55 : 0.35, E, \"trend\", 0);",
           "if (gain > -0.025 && close < ps.peakPx * 0.985 && me.depth48 >= 0.006 && me.r2 > 0 && sn && sn.avgR48 > -0.02 && exp < 0.90) {\n      return doBuy(a, exp < 0.60 ? 0.60 : 0.40, E, \"trend\", 0);")
V["pbTier"] = s
# 8 ddGuard22
V["ddGuard22"] = rep(src, "ddGuard: 0.03,", "ddGuard: 0.022,")
# 9 meltDisc: basket leg size discounted in overextended melt
s = src
s = rep(s, "return doBuy(a, PAR.basketFrac * riskScale(s), E, \"trend\", 0);",
           "return doBuy(a, PAR.basketFrac * Math.max(0.7, 1 - Math.max(0, sn.avgR24 - 0.03) * 5) * riskScale(s), E, \"trend\", 0);")
V["meltDisc"] = s
# 10 legStale: basket-leg positions exit if not working after 12 steps
s = src
s = rep(s, "  beStreak: number; // consecutive steps the breakeven-lock condition held",
           "  leg: boolean; // entered as a basket second leg while another position was held\n  beStreak: number; // consecutive steps the breakeven-lock condition held")
s = rep(s, '| { kind: "buy"; spend: bigint; mode: "trend" | "dip"; entryDepth: number; sig: number; reclaim?: boolean; dipIntended?: number; dipTrigPx?: number }',
           '| { kind: "buy"; spend: bigint; mode: "trend" | "dip"; entryDepth: number; sig: number; reclaim?: boolean; dipIntended?: number; dipTrigPx?: number; leg?: boolean }')
s = rep(s, "function doBuy(a: string, frac: number, E: bigint, mode: \"trend\" | \"dip\", entryDepth: number, reclaim = false, dipIntended = 0, dipTrigPx = 0): Decision {",
           "function doBuy(a: string, frac: number, E: bigint, mode: \"trend\" | \"dip\", entryDepth: number, reclaim = false, dipIntended = 0, dipTrigPx = 0, leg = false): Decision {")
s = rep(s, "pending[a] = { kind: \"buy\", spend: spend2, mode, entryDepth, sig: ind(a).sig, reclaim, dipIntended, dipTrigPx };",
           "pending[a] = { kind: \"buy\", spend: spend2, mode, entryDepth, sig: ind(a).sig, reclaim, dipIntended, dipTrigPx, leg };")
s = rep(s, "convBits: 0, beStreak: 0, trailStreak: 0, troughPx: open, reclaim: p.reclaim === true,",
           "convBits: 0, beStreak: 0, trailStreak: 0, troughPx: open, reclaim: p.reclaim === true, leg: p.leg === true,")
s = rep(s, "return doBuy(a, PAR.basketFrac * riskScale(s), E, \"trend\", 0);",
           "return doBuy(a, PAR.basketFrac * riskScale(s), E, \"trend\", 0, false, 0, 0, true);")
s = rep(s, "if (!ps.fromDip && age >= 24 && ps.peakGain < 0.015 && gain < 0 && me.r12 < 0 && me.score < 0.8) return doSell(a, 1.0, E, gain);",
           "if (!ps.fromDip && age >= 24 && ps.peakGain < 0.015 && gain < 0 && me.r12 < 0 && me.score < 0.8) return doSell(a, 1.0, E, gain);\n    if (ps.leg && age >= 12 && ps.peakGain < 0.01 && gain < 0 && me.r12 < 0) return doSell(a, 1.0, E, gain); // stale basket leg")
V["legStale"] = s
# 11 winnerBody: winner/melt adds need up-body (manage needs open: use close vs prev close proxy r2 already; use candle body via closes? manage lacks open; skip)
# 12 dipSizeDeep: deepest tier (>=2.2% & calm regime) base 100 already; mid tier depth>=1.4% & sig<=0.0035 base3; try dipBase1 52->58
V["dipBase58"] = rep(src, "dipBase1: 52,", "dipBase1: 58,")
# 13 trailMatureMin 0.028->0.024
V["trailMat24"] = rep(src, "trailMatureMin: 0.028,", "trailMatureMin: 0.024,")
# 14 beArm 0.015->0.013 (earlier breakeven lock arming)
V["beArm13"] = rep(src, "beArm: 0.015,", "beArm: 0.013,")
# 15 spikeFrac stays 0.98; spikeR4 0.008->0.006
V["spikeR406"] = rep(src, "spikeR4: 0.008,", "spikeR4: 0.006,")

for k, v in V.items():
    pathlib.Path(f"var31-{k}.ts").write_text(v)
    print("wrote", k)
