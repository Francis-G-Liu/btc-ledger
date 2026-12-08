# BTC Ledger v32

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Francis-G-Liu/btc-ledger/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Francis-G-Liu/btc-ledger/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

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
mid-tier dip and trim-funded second leg a touch larger. v30 adds
melt-regime discipline: the rollover and leadership rotation stand
down while the common factor is up at least 3% over 24 bars (inside
a melt-up, fading momentum is a pause and the leadership ranking is
noise; the parabolic exit handles exhaustion), pure-trend entries
that have not worked after 24 steps exit in full (converted dips
exempt), the endgame spike bank sells 98% on a 0.8% 4-bar thrust
(the stub keeps the buyback's thesis anchor alive), and grind
entries size a touch smaller. v31 adds a faded-winner final-steps
lock-in: from step 285 a position up more than 1.2% that has faded
off its peak is banked in full, where v30 required 1.5% outright —
banking a faded winner two steps early protects the scored
drawdown at no fee cost, while a winner still making highs keeps
its last two steps. v32 waits longer before diversifying out of a
concentrated winner (the diversify trim now needs a gain above
8.5%, so the winner's own parabolic exit funds the second legs at
a higher price instead of a fifth being sold early), stages late
basket/diversify/thrust-basket legs (60% now, the remainder on a
pullback turn, on strength, or after 12 steps — only the first
tranche carries the entry-mark dip that sets the scored
drawdown), and requires a cleaner path for grind entries
(efficiency at least 0.36).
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
