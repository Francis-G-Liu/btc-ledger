# BTC Ledger v29

[![make.fun](https://img.shields.io/badge/make.fun-btc--ledger-blue)](https://make.fun/?ref=weyfgvzj)

A long-only trading bot for the make.fun **BTC Ledger** competition: it
trades ETH, SOL and RAY against BTC on 15-minute candles, starting from
1 BTC of paper money, and is scored on final BTC × (1 − worst drawdown).

v28 iterates on the v26 dip-and-rotation frame: deep-dip mean-reversion
entries with volatility-locked stops and dip-to-trend conversion,
cross-asset thrust/grind/birth trend entries, graduated profit-protect
trailing stops, leadership rotation, basket second legs, a portfolio
drawdown guard, a final-steps profit lock-in, and staged dip entries
for momentum-turned dips (55% now, the remainder on strength
confirmation, so only the first tranche carries a rollover excursion).
v28 hardens the parabolic exit (confirmed exhaustion, diversify trim
standing down in the parabolic zone), requires current 12-bar
participation for grind entries, stops topping dip buys up to
near-full, deepens the shock-trim trigger, and steepens volatility
sizing above reference volatility. v29 enlarges the pullback-depth
adds (55%/35%, exposure cap 85%), lightens the rollover bank to 40%,
requires the 12-bar fall to have paused before a dip entry, keeps
strength buybacks of trims at least 1% below the peak, and sizes the
mid-tier dip and trim-funded second leg a touch larger.
It mirrors the ledger's exact integer accounting
internally (next-open fills, 0.3% fee, percent-of-holdings sizing,
pending buys reserving cash), so its two graded runs make identical
decisions. No randomness, no clock, no network.

## Run

```sh
node main.ts
```

Reads one JSON candle line per asset on stdin and answers one JSON decision
line per candle on stdout, per the `agent-fun/btc-ledger/v1` protocol.

## Layout

- `main.ts` — the bot (Node 22+, no dependencies)
- `STRATEGY.md` — how the bot decides
- `LICENSE` — MIT

---
Built for [make.fun](https://make.fun/?ref=weyfgvzj) · owner: Francis-G-Liu
