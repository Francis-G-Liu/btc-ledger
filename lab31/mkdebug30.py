src = open("../main.ts").read()
old = '''  pending[a] = { kind: "buy", spend: spend2, mode, entryDepth, sig: ind(a).sig, reclaim, dipIntended, dipTrigPx };'''
new = '''  pending[a] = { kind: "buy", spend: spend2, mode, entryDepth, sig: ind(a).sig, reclaim, dipIntended, dipTrigPx };
  const _i = ind(a); console.error(`BUY s=${stepCount} ${a} mode=${mode} frac=${frac.toFixed(3)} pct=${pct} sig=${_i.sig.toFixed(5)} score=${_i.score.toFixed(2)} r12=${_i.r12.toFixed(4)} r24=${_i.r24.toFixed(4)} d48=${_i.depth48.toFixed(4)} er=${_i.er32.toFixed(2)} avg24=${snap ? snap.avgR24.toFixed(4) : "?"} avg48=${snap ? snap.avgR48.toFixed(4) : "?"} depth=${entryDepth.toFixed(4)} dipInt=${dipIntended.toFixed(3)} reclaim=${reclaim} line=${(new Error().stack || "").split("\\n")[2]}`);'''
assert old in src; src = src.replace(old, new)
old2 = '''  pending[a] = { kind: "sell", qty: q, gain, frac };'''
new2 = '''  pending[a] = { kind: "sell", qty: q, gain, frac };
  console.error(`SELL s=${stepCount} ${a} frac=${frac.toFixed(2)} gain=${gain.toFixed(4)} pct=${pct} line=${(new Error().stack || "").split("\\n")[2]}`);'''
assert old2 in src; src = src.replace(old2, new2)
open("debug30.ts", "w").write(src)
print("ok")
