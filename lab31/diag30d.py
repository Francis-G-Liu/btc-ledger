import subprocess, json, sys
sys.path.insert(0, ".")
from data import ASSETS
from eval import PERTS, BASE, MIR, perturb

def run_debug(candles):
    proc = subprocess.Popen(["node", "debug30b.ts"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, bufsize=1)
    for s in range(len(candles["ETH"])):
        for a in ASSETS:
            c = candles[a][s]
            line = json.dumps({"asset": a, "t": c["t"], "open": str(c["o"]), "high": str(c["h"]), "low": str(c["l"]), "close": str(c["c"]), "volume": "0"}, separators=(",", ":"))
            proc.stdin.write(line + "\n"); proc.stdin.flush()
            proc.stdout.readline()
    proc.stdin.close()
    err = proc.stderr.read()
    proc.wait(timeout=10)
    return [l for l in err.splitlines() if l.startswith(("BUY", "SELL"))]

tapes = [("PRACTICE", BASE), ("SEED6", PERTS[6]), ("SEED9", PERTS[9]), ("SEED10", PERTS[10]), ("SEED11", perturb(BASE,11)), ("SEED18", perturb(BASE,18))]
for label, q in tapes:
    print(f"===== {label} =====")
    for l in run_debug(q):
        if "line=" in l:
            head, tail = l.split("line=", 1)
            loc = tail.strip().split(":")
            l = head + "L" + (loc[-2] if len(loc) >= 2 else "?")
        print(l)
