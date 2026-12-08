import sys; sys.path.insert(0,".")
from eval import BASE
for s in range(244,258):
    print(s, "ETH o/c", BASE["ETH"][s]["o"], BASE["ETH"][s]["c"], "| SOL o/c", BASE["SOL"][s]["o"], BASE["SOL"][s]["c"], "| RAY o/c", BASE["RAY"][s]["o"], BASE["RAY"][s]["c"])
print("ETH opens 283-287", [BASE["ETH"][s]["o"] for s in range(283,288)])
print("SOL opens 283-287", [BASE["SOL"][s]["o"] for s in range(283,288)])
# pert6 grind zone closes RAY 135-175
from eval import PERTS
t=PERTS[6]
print("pert6 RAY closes 136-172:", [t["RAY"][s]["c"] for s in range(136,173,4)])
print("pert6 avg check steps 138-142 closes ETH/SOL/RAY")
for s in range(136,144):
    print(s, t["ETH"][s]["c"], t["SOL"][s]["c"], t["RAY"][s]["c"])
