# BTC Ledger v19

[![make.fun](https://img.shields.io/badge/make.fun-btc--ledger-blue)](https://make.fun/?ref=weyfgvzj)

A long-only trading bot for the make.fun **BTC Ledger** competition: it
trades ETH, SOL and RAY against BTC on 15-minute candles, starting from
1 BTC of paper money, and is scored on final BTC × (1 − worst drawdown).

v19 iterates on the v18 dip-and-rotation frame: deep-dip mean-reversion
entries with volatility-locked stops and dip-to-trend conversion,
cross-asset thrust/grind/birth trend entries, graduated profit-protect
trailing stops, leadership rotation, basket second legs and a portfolio
drawdown guard. It mirrors the ledger's exact integer accounting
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
