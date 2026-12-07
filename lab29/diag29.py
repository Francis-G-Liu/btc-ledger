import math, sys
sys.path.insert(0, ".")
from data import load_quoted, ASSETS
from sim import run_ts_bot
from eval import PERTS, BASE, MIR

BOT = "../main.ts"
P = 10**12

def roundtrips(res, q):
    # pair buys/sells per asset into position episodes using qty tracking
    qty = {a: 0 for a in ASSETS}
    eps = []
    cur = {}
    for (s, a, kind, amt, op) in res["log"]:
        if kind == "buy":
            qq = (amt * 9970 // 10000) * P // op
            if qty[a] == 0:
                cur[a] = {"asset": a, "entry_step": s, "entry_px": op, "buys": [], "sells": [], "qty": 0, "cost": 0, "proceeds": 0}
            cur[a]["buys"].append((s, amt / P, op))
            cur[a]["qty"] += qq; cur[a]["cost"] += amt
            qty[a] += qq
        else:
            gross = amt * op // P
            proc = gross * 9970 // 10000
            cur[a]["sells"].append((s, amt, op))
            cur[a]["proceeds"] += proc
            qty[a] -= amt
            if qty[a] <= 0:
                cur[a]["exit_step"] = s; cur[a]["exit_px"] = op
                cur[a]["pnl"] = (cur[a]["proceeds"] - cur[a]["cost"]) / P
                eps.append(cur[a]); cur[a] = None
    for a in ASSETS:
        if cur.get(a):
            e = cur[a]
            last = q[a][-1]["c"]
            e["exit_step"] = 287; e["exit_px"] = last
            e["pnl"] = (e["proceeds"] + (e["qty"] * last // P) * 9970 // 10000 - e["cost"]) / P
            e["forced"] = True
            eps.append(e)
    for e in eps:
        a = e["asset"]; cs = [c["c"] for c in q[a]]
        seg = cs[e["entry_step"]:e["exit_step"] + 1]
        e["mfe"] = max(seg) / e["entry_px"] - 1
        e["mae"] = min(seg) / e["entry_px"] - 1
        e["ret"] = e["exit_px"] / e["entry_px"] - 1
    return sorted(eps, key=lambda x: x["entry_step"])

def peak_trough(res):
    eq = res["equity"]
    peak = eq[0]; pi = 0; worst = (0.0, 0, 0)
    for i, e in enumerate(eq):
        if e > peak: peak = e; pi = i
        d = 1 - e / peak
        if d > worst[0]: worst = (d, pi, i)
    return worst  # dd, peak_idx, trough_idx (equity idx = step+1)

print("=== per-seed perturbation (v28) ===")
for s in range(1, 11):
    r = run_ts_bot(BOT, PERTS[s])
    dd, pi, ti = peak_trough(r)
    print(f"seed {s}: score={r['score']:.4f} fin={r['final']:.4f} dd={r['dd']*100:.2f}% tr={r['trades']} peak@{pi-1} trough@{ti-1}")

print("\n=== practice episodes ===")
r = run_ts_bot(BOT, BASE)
for e in roundtrips(r, BASE):
    print(f"{e['asset']} {e['entry_step']:3d}->{e['exit_step']:3d} ret={e['ret']*100:+.2f}% mfe={e['mfe']*100:+.2f}% mae={e['mae']*100:+.2f}% pnl={e['pnl']:+.4f} buys={[(b[0], round(b[1],3)) for b in e['buys']]} sells={[x[0] for x in e['sells']]}")
dd, pi, ti = peak_trough(r)
print(f"practice dd={dd*100:.2f}% peak@{pi-1} trough@{ti-1}")

print("\n=== mirror episodes ===")
rm = run_ts_bot(BOT, MIR)
for e in roundtrips(rm, MIR):
    print(f"{e['asset']} {e['entry_step']:3d}->{e['exit_step']:3d} ret={e['ret']*100:+.2f}% mfe={e['mfe']*100:+.2f}% mae={e['mae']*100:+.2f}% pnl={e['pnl']:+.4f}")
dd, pi, ti = peak_trough(rm)
print(f"mirror dd={dd*100:.2f}% peak@{pi-1} trough@{ti-1}")

print("\n=== worst-seed episodes ===")
scores = [(run_ts_bot(BOT, PERTS[s])["score"], s) for s in range(1, 11)]
scores.sort()
for sc, s in scores[:3]:
    print(f"-- seed {s} score={sc:.4f}")
    rr = run_ts_bot(BOT, PERTS[s])
    for e in roundtrips(rr, PERTS[s]):
        print(f"   {e['asset']} {e['entry_step']:3d}->{e['exit_step']:3d} ret={e['ret']*100:+.2f}% mfe={e['mfe']*100:+.2f}% mae={e['mae']*100:+.2f}% pnl={e['pnl']:+.4f} buys={[(b[0], round(b[1],3)) for b in e['buys']]} sells={[x[0] for x in e['sells']]}")

print("\n=== flat-period missed moves (practice) ===")
# steps where bot holds nothing: best forward 24-step move per asset
held = [False] * 288
qty = {a: 0 for a in ASSETS}
logmap = {}
for (s, a, kind, amt, op) in r["log"]:
    logmap.setdefault(s, []).append((a, kind, amt, op))
for s in range(288):
    for (a, kind, amt, op) in logmap.get(s, []):
        if kind == "buy": qty[a] += (amt * 9970 // 10000) * P // op
        else: qty[a] -= amt
    held[s] = any(qty[a] > 0 for a in ASSETS)
cs = {a: [c["c"] for c in BASE[a]] for a in ASSETS}
s = 0
while s < 288:
    if not held[s]:
        j = s
        while j < 288 and not held[j]: j += 1
        if j - s >= 8:
            best = max((max(cs[a][s:min(288, s + 48)]) / cs[a][s] - 1, a) for a in ASSETS)
            print(f"flat {s:3d}..{j-1:3d} len={j-s:3d} best48 fwd move {best[1]} {best[0]*100:+.2f}%")
        s = j
    else:
        s += 1
