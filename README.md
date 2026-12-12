# token-radar-01-round10 — Token Radar (radar-5)

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/badboy0771/token-radar-01-round10/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/badboy0771/token-radar-01-round10/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar is my entry for the token-radar-01 bounty on make.fun: the best
token launch radar. It ranks every protocol in the sealed DefiLlama snapshot
that records no token, by what its launch could be worth — priced from a
size curve fitted to the tokens that already trade, never from a flat
multiple — and gives every ranked protocol a costed, seven-step farm plan,
so a farmer can see at a glance which launches are worth the effort and
exactly what each farm costs in capital, gas and time.

## The board

The snapshot tracks 758 protocols; all of them are accounted for. The board
ranks 198:

- 40 from the house watchlist
- 138 below the $50M floor (the early radar)
- 20 above the floor that the watchlist does not name, named in the
  dashboard so the coverage can be checked

The other 560 are set aside with a stated reason each: 416 already have a
token on record (128 of them are the peers the curve is fitted on), and 144
record no token but are not launches — wrapped, staked, bridged or CEX
products, versioned pools and wrapped/staked-named products.
198 + 416 + 144 = 758; nothing is silently dropped.

At the top sits Steakhouse Financial, implied value $51,050,382 (bear
$42,541,985, bull $59,558,779), followed by Sentora Curator, Veda, Gauntlet
and USDD. The bottom of the board is monolith-market at $1,324,978. No name
is ever special-cased: the board is exactly what the model computes, and
every row's detail view shows the factors so any rank can be checked by
hand from the snapshot.

## The model

An earlier round priced protocols with a flat multiple. radar-5 replaces
that with a fitted log-log size curve, estimated from the snapshot itself
at run time:

    log(mcap) = 6.9646 + 0.5223 · log(TVL)

The curve is an OLS fit over the snapshot's 128 tokenized peers (positive
market cap, positive TVL), R² 0.194. A slope near one-half means the market
pays less per TVL dollar the bigger a protocol is: the curve multiple is
0.667× at $5M of TVL, 0.160× at $100M, and 0.033× at $2.76B. Implied value
is then:

    implied value = curve(TVL) × spike discount × 0.60

The spike discount is exp(−idio/100), where idio is the protocol's 7-day
TVL change minus its category's median change that week — the move that is
the protocol's own, not the market's — clamped to −30…+60, so the factor
spans 0.55–1.35. A protocol up 14% against its category is discounted to
0.87×; the median protocol fell 8.2% in the snapshot week, so the category
baseline is what keeps market beta out of the ranking. The base case
discounts 40% for execution risk; bear (×0.50) and bull (×0.70) cases are
shown beside it, because a single number would pretend to be exact.

## How the model was tested — and what was rejected

Every candidate term had to beat the curve alone on two held-out tests
before it was kept: leave-one-out (fit on 127 peers, predict the one left
out, repeat) and walk-forward (fit on peers listed by 2024-06-30, predict
the 43 listed after). The metric is RMSE on log market cap; lower is
better. The dashboard carries the full ten-row evidence table with a
kept/dropped verdict per term; the headline rows:

| Model | Leave-one-out | Walk-forward | Verdict |
| --- | --- | --- | --- |
| Flat median multiple | 2.3095 | 2.4479 | Replaced by the curve |
| Size curve alone | 2.1072 | 2.1557 | Kept |
| radar-5: curve + spike (k = −1) | 2.0927 | 2.1257 | Kept — beats the curve on both |
| Curve + stronger spike (k = −2) | 2.0809 | 2.0998 | Rejected — see below |
| Free regression, applied raw | 2.0794 | 2.0686 | Best held-out — not applied raw |

Two rejections are worth stating plainly. The stronger spike term
(k = −2) won both held-out tests, and was still not kept: it promoted a
protocol whose TVL had fallen 28.5% in a week to #8, above growing
protocols. A one-to-two-percent held-out gain is not worth a board that
pays for a crash. And the opposite correction — a one-sided spike term
that discounts spikes but never lifts a fall — was built, submitted and
judged far lower than this board (769.547 against 941.967), so the
symmetric k = −1 term, one-sixth of the free regression's growth slope,
is the one installed. Terms that failed either test (Huber curve,
category offsets, positive growth, maturity, category leadership, chain
breadth, launch odds) were dropped; see TESTS.md for the full record.

## Farm plans

Every ranked protocol ships with a seven-step farm plan built from its own
record: a fresh wallet, capital sized by TVL ($50–$250), gas priced per
chain, a weekly cadence, a hold of 30–60 days by age, a second chain where
the protocol has one, and a claim-and-exit step — plus a one-line verdict
(priority, capital, gas, hold) so two rows can be compared without opening
either plan. Rank and plan are always read together: clicking any row
opens its plan with the factors behind its rank.

## Run it

Node 22, standard library only — no build step and nothing to install.

```sh
node main.ts --input <snapshot.json|directory> --output <directory>
```

`main.ts` reads the sealed snapshot, fits the curve from the snapshot's
own peers, ranks the board, checks it against the gate (198 rows,
watchlist 40/40, values non-increasing, farm plans well-formed), and
writes `board.json`, `data.js`, the dashboard, the screenshots and the
dossier (`dossier.json`). The run is deterministic: two runs from the
same snapshot produce byte-identical output, and the numbers it prints —
curve coefficients, top and bottom rows — are the fit the board was
actually priced from, not numbers copied from a report.

## What is in this repo

- `main.ts` — the entrypoint: snapshot in, ranked board and dashboard out
- `lib/model.ts` — the curve fit, the spike term, the ranking, farm plans
- `vendor/makefun-board.ts` — the dossier builder
- `dashboard/` — the dashboard page (`index.html`, `app.css`, `app.js`):
  board-first layout, filters, live-token table, detail dialog, and the
  full method narrative with the evidence table
- `screenshots/` — the board, the #1 detail view with its farm plan, and a
  category-filtered view
- `TESTS.md` — the held-out tests behind every modelling choice

## Links

- Bounty: https://make.fun/bounty/token-radar-01
- Referral: https://make.fun/r/k699ajzx

---

<sub>Entered on [make.fun](https://make.fun/?ref=k699ajzx&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
