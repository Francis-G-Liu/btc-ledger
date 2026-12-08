import pathlib
src = pathlib.Path("../main.ts").read_text()
def rep(s, old, new, n=1):
    assert s.count(old) >= n, f"NOT FOUND: {old[:80]}"
    return s.replace(old, new, n)
V={}
# rollNoBank: rollover only exits fully on confirmed negative r4; no partial bank
s = src
s = rep(s, """    if (ps.fromDip && age >= PAR.rollAge && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < PAR.rollScore && !ps.ytrailTrimmed && !(sn && sn.avgR24 >= 0.03)) {
      ps.ytrailTrimmed = true;
      // Momentum merely fading: bank part. Momentum already negative on
      // the 4-bar window: the rollover is confirmed, so exit fully now
      // instead of paying a second fee leg into the trailing stop.
      return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);
    }""",
"""    if (ps.fromDip && age >= PAR.rollAge && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < PAR.rollScore && !ps.ytrailTrimmed && !(sn && sn.avgR24 >= 0.03) && me.r4 < 0) {
      ps.ytrailTrimmed = true;
      return doSell(a, 1.0, E, gain);
    }""")
V["rollNoBank"] = s
# basketAvg24 gate 0.015 -> 0.012
V["basketAvg12"] = rep(src, "sn.breadth >= 2 && sn.avgR24 >= 0.015", "sn.breadth >= 2 && sn.avgR24 >= 0.012")
# basketR8 0.012 -> 0.010
V["basketR810"] = rep(src, "basketScore: 0.8, basketR8: 0.012,", "basketScore: 0.8, basketR8: 0.010,")
# basketScore 0.8 -> 0.7
V["basketScore07"] = rep(src, "basketScore: 0.8,", "basketScore: 0.7,")
# thrust basket avgR24 0.02 -> 0.016
V["tbAvg16"] = rep(src, "if (thrust && sn.avgR24 >= 0.02 && me.score >= PAR.basketScore", "if (thrust && sn.avgR24 >= 0.016 && me.score >= PAR.basketScore")
# dip soft TP: softTpHard 0.02 -> 0.019 (exit dip1 one step earlier? gain path) - skip mirror risk; try dipTp 0.024->0.023
V["dipTp23"] = rep(src, "dipTp: 0.024,", "dipTp: 0.023,")
# winnerExp 0.60 -> 0.65
V["winnerExp65"] = rep(src, "winnerExp: 0.60,", "winnerExp: 0.65,")
# melt completion size 0.20 -> 0.24 (the doBuy 0.20 in melt completion)
s = src
s = rep(s, "if (!ps.trimmed && age >= 2 && gain > 0.012 && exp < 0.90 && me.score >= 1.2 && me.r2 > 0 && sn && sn.avgR4 >= 0.003 && sn.leader === a) {\n      return doBuy(a, 0.20, E, \"trend\", 0);",
           "if (!ps.trimmed && age >= 2 && gain > 0.012 && exp < 0.90 && me.score >= 1.2 && me.r2 > 0 && sn && sn.avgR4 >= 0.003 && sn.leader === a) {\n      return doBuy(a, 0.24, E, \"trend\", 0);")
V["meltComp24"] = s
# combos with lockFade
lf = rep(src, "if (s >= 285 && gain > 0.015 && !ps.lockDone) {",
    "if (s >= 285 && gain > 0.012 && (gain > 0.015 || close < ps.peakPx * 0.997 || me.r4 < 0) && !ps.lockDone) {")
V["lf+rollNoBank"] = rep(lf, """    if (ps.fromDip && age >= PAR.rollAge && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < PAR.rollScore && !ps.ytrailTrimmed && !(sn && sn.avgR24 >= 0.03)) {
      ps.ytrailTrimmed = true;
      // Momentum merely fading: bank part. Momentum already negative on
      // the 4-bar window: the rollover is confirmed, so exit fully now
      // instead of paying a second fee leg into the trailing stop.
      return doSell(a, me.r4 < 0 ? 1.0 : PAR.rollFrac, E, gain);
    }""",
"""    if (ps.fromDip && age >= PAR.rollAge && gain > 0.005 && me.r12 < 0.016 && me.r8 < 0.02 && me.score < PAR.rollScore && !ps.ytrailTrimmed && !(sn && sn.avgR24 >= 0.03) && me.r4 < 0) {
      ps.ytrailTrimmed = true;
      return doSell(a, 1.0, E, gain);
    }""")
V["lf+basketAvg12"] = rep(lf, "sn.breadth >= 2 && sn.avgR24 >= 0.015", "sn.breadth >= 2 && sn.avgR24 >= 0.012")
V["lf+basketR810"] = rep(lf, "basketScore: 0.8, basketR8: 0.012,", "basketScore: 0.8, basketR8: 0.010,")
for k,v in V.items():
    pathlib.Path(f"var31-{k}.ts").write_text(v); print("wrote",k)
