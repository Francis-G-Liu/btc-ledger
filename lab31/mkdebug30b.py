src = open("../main.ts").read()
old = '''  pending[a] = { kind: "sell", qty: q, gain, frac };'''
new = '''  pending[a] = { kind: "sell", qty: q, gain, frac };
  const _p = pos[a]; const _i = ind(a);
  console.error(`SELL s=${stepCount} ${a} frac=${frac.toFixed(2)} gain=${gain.toFixed(4)} peakGain=${_p ? _p.peakGain.toFixed(4) : "?"} age=${_p ? stepCount - _p.entryStep : "?"} fromDip=${_p ? _p.fromDip : "?"} mode=${_p ? _p.mode : "?"} r2=${_i.r2.toFixed(4)} r4=${_i.r4.toFixed(4)} r8=${_i.r8.toFixed(4)} r12=${_i.r12.toFixed(4)} score=${_i.score.toFixed(2)} avgR4=${snap ? snap.avgR4.toFixed(4) : "?"} avgR12=${snap ? snap.avgR12.toFixed(4) : "?"} avgR24=${snap ? snap.avgR24.toFixed(4) : "?"} leader=${snap ? snap.leader : "?"} line=${(new Error().stack || "").split("\\n")[2]}`);'''
assert old in src; src = src.replace(old, new)
oldb = '''  pending[a] = { kind: "buy", spend: spend2, mode, entryDepth, sig: ind(a).sig, reclaim, dipIntended, dipTrigPx };'''
newb = '''  pending[a] = { kind: "buy", spend: spend2, mode, entryDepth, sig: ind(a).sig, reclaim, dipIntended, dipTrigPx };
  const _ib = ind(a); console.error(`BUY s=${stepCount} ${a} mode=${mode} frac=${frac.toFixed(3)} pct=${pct} score=${_ib.score.toFixed(2)} r4=${_ib.r4.toFixed(4)} r12=${_ib.r12.toFixed(4)} r24=${_ib.r24.toFixed(4)} er=${_ib.er32.toFixed(2)} avgR24=${snap ? snap.avgR24.toFixed(4) : "?"} line=${(new Error().stack || "").split("\\n")[2]}`);'''
assert oldb in src; src = src.replace(oldb, newb)
open("debug30b.ts", "w").write(src)
print("ok")
