import subprocess, json
from data import load_quoted, ASSETS
P = 10**12

def run_bot(decide, candles=None):
    q = candles if candles is not None else load_quoted()
    n = len(q["ETH"])
    btc = P
    qty = {a: 0 for a in ASSETS}
    latest = {a: None for a in ASSETS}
    hist = {a: [] for a in ASSETS}
    pending = []
    trades = 0
    rejected = 0
    equity = [P]
    trade_log = []
    for s in range(n):
        for od in pending:
            a = od["asset"]
            op = q[a][s]["o"]
            if od["kind"] == "buy":
                qq = (od["spend"] * 9970 // 10000) * P // op
                if qq == 0:
                    rejected += 1
                else:
                    btc -= od["spend"]; qty[a] += qq; trades += 1
                    trade_log.append((s, a, "buy", od["spend"], op))
            else:
                gross = od["qty"] * op // P
                btc += gross * 9970 // 10000
                qty[a] -= od["qty"]; trades += 1
                trade_log.append((s, a, "sell", od["qty"], op))
        pending = []
        for a in ASSETS:
            c = q[a][s]
            latest[a] = c["c"]
            hist[a].append(c["c"])
            E = btc + sum(qty[x] * latest[x] // P for x in ASSETS if latest[x] is not None)
            state = {"step": s, "asset": a, "candle": c, "hist": hist, "E": E, "btc": btc,
                     "qty": dict(qty), "latest": dict(latest), "pending": list(pending), "trades": trades}
            action, pct = decide(state)
            if action == "buy":
                spend = E * pct // 100
                reserved = sum(o["spend"] for o in pending if o["kind"] == "buy")
                if spend > btc - reserved or spend <= 0 or s == n - 1:
                    rejected += 1
                else:
                    pending.append({"asset": a, "kind": "buy", "spend": spend})
            elif action == "sell":
                want = E * pct // 100
                qq = want * P // latest[a]
                pend_sell = sum(o["qty"] for o in pending if o["kind"] == "sell" and o["asset"] == a)
                avail = qty[a] - pend_sell
                if avail <= 0:
                    rejected += 1
                else:
                    qq = min(qq, avail)
                    if qq == 0 or s == n - 1:
                        rejected += 1
                    else:
                        pending.append({"asset": a, "kind": "sell", "qty": qq})
        equity.append(btc + sum(qty[x] * latest[x] // P for x in ASSETS))
    F = btc
    for a in ASSETS:
        if qty[a] > 0:
            F += (qty[a] * latest[a] // P) * 9970 // 10000
    equity.append(F)
    peak = equity[0]; keep_num, keep_den = equity[0], equity[0]
    for e in equity:
        peak = max(peak, e)
        if e * keep_den < keep_num * peak:
            keep_num, keep_den = e, peak
    score = F * keep_num // keep_den
    dd = 1 - keep_num / keep_den
    return {"score": score / P, "final": F / P, "dd": dd, "trades": trades, "rejected": rejected, "log": trade_log, "equity": equity}

def mirror_candles(q=None):
    q = q or load_quoted()
    out = {}
    for a in ASSETS:
        cs = [x["c"] for x in q[a]]; os_ = [x["o"] for x in q[a]]
        mc = [cs[0]]; mo = [cs[0]]
        for i in range(1, len(cs)):
            mc.append(int(mc[-1] * cs[i-1] / cs[i]))
            mo.append(int(mc[-1] * cs[i-1] / os_[i]) if os_[i] else mc[-1])
        out[a] = [{"t": q[a][i]["t"], "o": mo[i], "h": max(mo[i], mc[i]), "l": min(mo[i], mc[i]), "c": mc[i]} for i in range(len(cs))]
    return out

class BotProcess:
    """Drive a TS bot (node main.ts) line by line."""
    def __init__(self, bot_path):
        self.proc = subprocess.Popen(["node", bot_path], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
    def decide(self, state):
        c = state["candle"]
        line = json.dumps({"asset": state["asset"], "t": c["t"], "open": str(c["o"]), "high": str(c["h"]), "low": str(c["l"]), "close": str(c["c"]), "volume": "0"}, separators=(",", ":"))
        self.proc.stdin.write(line + "\n"); self.proc.stdin.flush()
        out = self.proc.stdout.readline()
        if not out:
            return ("hold", 0)
        try:
            d = json.loads(out)
            if d.get("action") in ("buy", "sell") and isinstance(d.get("pct"), (int, float)):
                return (d["action"], int(d["pct"]))
        except Exception:
            pass
        return ("hold", 0)
    def close(self):
        try:
            self.proc.stdin.close()
            self.proc.wait(timeout=10)
        except Exception:
            self.proc.kill()

def run_ts_bot(bot_path, candles=None):
    bp = BotProcess(bot_path)
    try:
        return run_bot(bp.decide, candles)
    finally:
        bp.close()
