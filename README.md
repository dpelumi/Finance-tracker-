# CONSISTENCY//10 — Prop Firm Consistency Tracker

Beat the **15% consistency rule within 10 trading days**.

Most prop firms fail traders who are profitable but inconsistent: if your single best day is more than 15% of your total profit, the challenge is rejected — no matter how much you made. This tracker shows your live consistency score, your 10-day pace, and exactly how much you can make today without breaking the rule.

## The rule

```
Consistency Score = Best Day Profit ÷ Total Profit × 100   →   must be ≤ 15%
```

- **Even spread wins:** a 10% profit target over 10 days = ~$1,000/day on a $100k account → every day is 10% of total → passes.
- **Front-loading fails:** a $6,200 hero day on an $8,000 total = 77% consistency → fails, even though you're profitable.
- **Dilution fixes it:** if one day already blew the cap, add steady profit on *other* days. Required total = Best Day ÷ 15%. The tracker computes the exact dilution needed and spreads it over your remaining days.

## Features

- **Live consistency gauge** — best-day share vs the 15% cap, with near-cap warnings
- **10-day pace plan** — days used/left, required $/day, ideal even-spread day, dilution plan
- **What-If simulator** — slide a hypothetical day's P&L and see pass/fail *before* you trade it, plus your safe zone (max today / min needed to dilute)
- **Daily P&L bars** with 15% cap + ideal-pace lines, and a cumulative equity curve vs target
- **Daily breakdown table** — each day's share of total with ✓/⚠/✗ consistency checks
- **Trade log** — symbol, direction, lots, entry→exit with auto P&L, notes; per-day delete
- **Risk limits** — max daily loss, max drawdown, profit factor, win rate, expectancy
- **Challenge settings** — starting balance, profit target %, consistency %, max days, daily-loss & drawdown limits (defaults: $100k, 10%, 15%, 10 days, 5%, 10%)
- **Demo data** — one-click *Passing* (even spread) and *Failing* (front-loaded) examples
- **CSV export** — trades + daily summary + verdict
- Data persists in your browser via `localStorage` — no account, no server

## Run it

No build step, no dependencies. Any static server works:

```bash
python3 -m http.server 8000 --bind 0.0.0.0
# open http://localhost:8000
```

Or just open `index.html` in a browser.

## Files

| File | Purpose |
|---|---|
| `index.html` | Layout & markup |
| `style.css` | Dark trading-terminal theme |
| `app.js` | Consistency math, charts, pace plan, simulator, persistence |

## How to beat it (the strategy)

1. **Cap every day from day 1** at 15% of your running total — check the What-If slider before you size up.
2. **Aim for target ÷ 10 per day.** Boring and even beats exciting and spiky.
3. **If a day blows the cap, dilute — don't chase.** Add small steady wins on remaining days; each dollar shrinks the best day's share.
4. **Watch the other limits:** max daily loss and max drawdown fail challenges just as fast.

> For education and challenge planning — not financial advice. Always confirm your firm's exact consistency definition (some use 20%, or exclude losing days).
