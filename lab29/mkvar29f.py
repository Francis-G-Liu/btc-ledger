import sys
champ = open("var29-combo3cap085.ts").read()

def rep(s, old, new, cnt=1):
    assert old in s, old
    return s.replace(old, new, cnt)

def dipB2(s, v): return rep(s, "dipBase2: 82", f"dipBase2: {v}")
def pb55(s): return rep(s, "return doBuy(a, exp < 0.60 ? 0.50 : 0.30, E, \"trend\", 0);",
                        "return doBuy(a, exp < 0.60 ? 0.55 : 0.35, E, \"trend\", 0);")
def leg240(s): return rep(s, "leg2Frac: 0.32", "leg2Frac: 0.40")

V = {}
V["f1"] = dipB2(champ, "88")
V["f2"] = pb55(dipB2(champ, "88"))
V["f3"] = leg240(dipB2(champ, "88"))
V["f4"] = leg240(pb55(dipB2(champ, "88")))
V["f5"] = dipB2(champ, "85")
V["f6"] = dipB2(champ, "92")
V["f7"] = rep(dipB2(champ, "88"), "dipBase1: 52", "dipBase1: 58")
V["f8"] = pb55(champ)  # = c_pb55, sanity

names = sys.argv[1:] or list(V)
for n in names:
    open(f"var29-{n}.ts", "w").write(V[n])
    print(n)
