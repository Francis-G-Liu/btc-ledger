import gzip, json, os
KIT = os.path.expanduser("~/workspace/makefun/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4-kit")
ASSETS = ["ETH", "SOL", "RAY"]
P = 10**12

def load_raw(sym):
    rows = []
    with gzip.open(f"{KIT}/dataset/candles/{sym}.ndjson.gz", "rt") as f:
        for line in f:
            rows.append(json.loads(line))
    return rows

def load_quoted():
    btc = load_raw("BTC")
    out = {}
    for a in ASSETS:
        rows = load_raw(a)
        q = []
        for r, b in zip(rows, btc):
            assert r["t"] == b["t"]
            o = int(r["o"]) * P // int(b["o"])
            c = int(r["c"]) * P // int(b["c"])
            h = max(o, c, int(r["h"]) * P // int(b["l"]))
            l = min(o, c, int(r["l"]) * P // int(b["h"]))
            q.append({"t": r["t"], "o": o, "h": h, "l": l, "c": c})
        out[a] = q
    return out
