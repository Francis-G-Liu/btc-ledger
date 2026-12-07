import sys
champ = open("var29-combo3cap085.ts").read()
src = open("../main.ts").read()

def rep(s, old, new, cnt=1):
    assert old in s, old
    return s.replace(old, new, cnt)

V = {}
V["c_pb55"] = rep(champ, "return doBuy(a, exp < 0.60 ? 0.50 : 0.30, E, \"trend\", 0);",
                  "return doBuy(a, exp < 0.60 ? 0.55 : 0.35, E, \"trend\", 0);")
V["c_roll035"] = rep(champ, "rollFrac: 0.4", "rollFrac: 0.35")
V["c_roll045"] = rep(champ, "rollFrac: 0.4", "rollFrac: 0.45")
V["c_dipBase2"] = rep(champ, "dipBase2: 82", "dipBase2: 88")
V["c_dipTranche"] = rep(champ, "if (me.score > -0.2) return doBuy(a, intended * 0.55, E, \"dip\", arm.depth, false, intended, close);",
                        "if (me.score > -0.2) return doBuy(a, intended * 0.60, E, \"dip\", arm.depth, false, intended, close);")
V["c_dipStage03"] = rep(champ, "if (me.score > -0.2) return doBuy(a, intended * 0.55, E, \"dip\", arm.depth, false, intended, close);",
                        "if (me.score > -0.3) return doBuy(a, intended * 0.55, E, \"dip\", arm.depth, false, intended, close);")
V["c_leg240"] = rep(champ, "leg2Frac: 0.32", "leg2Frac: 0.40")
V["c_basket055"] = rep(champ, "basketFrac: 0.60", "basketFrac: 0.55")
V["c_basket065"] = rep(champ, "basketFrac: 0.60", "basketFrac: 0.65")
V["c_extGain"] = rep(champ, "extGain: 0.045", "extGain: 0.04")
V["c_trailMat"] = rep(champ, "trailMatureSig: 5.0", "trailMatureSig: 4.5")
V["c_fastFail"] = rep(champ, "if (!ps.fromDip && age >= 4 && gain <= -0.008 && me.score < 0.5 && sn && sn.avgR24 < 0.01) return doSell(a, 1.0, E, gain); // fast-fail",
                      "if (!ps.fromDip && age >= 4 && gain <= -0.008 && me.score < 0.3 && sn && sn.avgR24 < 0.01) return doSell(a, 1.0, E, gain); // fast-fail")
V["c_winnerExp"] = rep(champ, "winnerExp: 0.60", "winnerExp: 0.65")
V["c_winnerAdd20"] = rep(champ, "winnerAdd: 0.16", "winnerAdd: 0.20")
V["c_pbAddPar"] = rep(champ, "pbAdd: 0.60514", "pbAdd: 0.55")
V["c_buyback"] = rep(champ, "buybackFrac: 0.37326", "buybackFrac: 0.42")

# stageBasket2 on champion base: dip-style top-up gates (no score gate)
def add_staging2(s):
    s = rep(s, "  dipIntended: number; // v26: intended full dip size before tranche split (0 = unstaged)",
"""  dipIntended: number; // v26: intended full dip size before tranche split (0 = unstaged)
  stagedIntended: number; // v29: intended full trend size before tranche split (0 = unstaged)
  stagedDone: boolean; // v29: trend top-up tranche already bought""")
    s = rep(s, '| { kind: "buy"; spend: bigint; mode: "trend" | "dip"; entryDepth: number; sig: number; reclaim?: boolean; dipIntended?: number; dipTrigPx?: number }',
'| { kind: "buy"; spend: bigint; mode: "trend" | "dip"; entryDepth: number; sig: number; reclaim?: boolean; dipIntended?: number; dipTrigPx?: number; stagedIntended?: number }')
    s = rep(s, 'function doBuy(a: string, frac: number, E: bigint, mode: "trend" | "dip", entryDepth: number, reclaim = false, dipIntended = 0, dipTrigPx = 0): Decision {',
'function doBuy(a: string, frac: number, E: bigint, mode: "trend" | "dip", entryDepth: number, reclaim = false, dipIntended = 0, dipTrigPx = 0, stagedIntended = 0): Decision {')
    s = rep(s, 'pending[a] = { kind: "buy", spend: spend2, mode, entryDepth, sig: ind(a).sig, reclaim, dipIntended, dipTrigPx };',
'pending[a] = { kind: "buy", spend: spend2, mode, entryDepth, sig: ind(a).sig, reclaim, dipIntended, dipTrigPx, stagedIntended };')
    s = rep(s, "dipIntended: p.dipIntended ?? 0, dipTrigPx: p.dipTrigPx ?? 0, dipTopped: (p.dipIntended ?? 0) <= 0,",
"dipIntended: p.dipIntended ?? 0, dipTrigPx: p.dipTrigPx ?? 0, dipTopped: (p.dipIntended ?? 0) <= 0,\n          stagedIntended: p.stagedIntended ?? 0, stagedDone: (p.stagedIntended ?? 0) <= 0,")
    s = rep(s, "  const exp = eNum > 0 ? Number((ps.qty * BigInt(Math.round(close))) / P) / eNum : 0;",
"""  if (!ps.stagedDone && ps.stagedIntended > 0 && s < 280 && !(ps.reclaim && age < 16 && gain < 0.03)) {
    const strength = age >= 2 && age <= 24 && gain > -0.008 && close >= ps.entryPx * 1.001 && sn !== null && sn.avgR24 > -0.012;
    const baseHeld = age >= 12 && age <= 24 && gain > -0.008 && sn !== null && sn.avgR24 > -0.012;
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
    s = rep(s, 'return doBuy(a, PAR.basketFrac * riskScale(s), E, "trend", 0);',
'''const bf = PAR.basketFrac * riskScale(s);
      if (me.score < 1.2) return doBuy(a, bf * 0.55, E, "trend", 0, false, 0, 0, bf);
      return doBuy(a, bf, E, "trend", 0);''')
    return s

V["c_stageBasket2"] = add_staging2(champ)

names = sys.argv[1:] or list(V)
for n in names:
    open(f"var29-{n}.ts", "w").write(V[n])
    print(n)
