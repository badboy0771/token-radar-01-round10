# token-radar-01 ROUND 4 — model radar-5: held-out tests

Model: `implied value = curve(TVL) × spike discount × 0.60`,
`curve(TVL) = exp(6.9646 + 0.5223 × ln TVL)`, fitted by OLS on log market cap
against log TVL over the snapshot's 128 tokenized peers (R² 0.194, residual
RMSE 2.0771 in log space). Spike discount `exp(−idio/100)`, idio = the
protocol's 7d change minus its category's median change, clamped −30…+60.
Bear ×0.50, bull ×0.70. Board: all 198 rankable protocols (40 watchlist +
138 below the $50M floor + 20 above it). No name is special-cased.

## How each term was tested

Score: root mean squared error on log market cap over the 128 tokenized
peers (lower is better). Two blind tests per term:

- **Leave-one-out (LOO):** fit on 127 peers, predict the one left out, repeat.
- **Walk-forward (WF):** fit on peers listed by 2024-06-30 (52 peers), predict
  the 43 listed after.

A term is kept only if it beats the curve alone on BOTH tests. Analysis
scripts: `~/workspace/makefun/token-radar-01/round4-support/analysis/`
(`heldout.py`, `heldout2.py`, `heldout3.py`, `heldout4.py`, `heldout5.py`,
`boards.py`, `board_ref.py`, `coverage.py`, `analyze.py`).

| Term | LOO | WF | Verdict |
|---|---|---|---|
| Flat median multiple (baseline) | 2.3095 | 2.4479 | Replaced by the curve |
| Log-log size curve, OLS | 2.1072 | 2.1557 | KEPT — beats flat 1.10x / 1.14x |
| Log-log size curve, Huber-robust (slope 0.5517) | 2.1027 | 2.1686 | Dropped — mixed, WF worse |
| Curve + category offsets (shrunk, k=3) | 2.1419 | 2.2163 | Dropped — worse on both |
| Curve + positive growth, radar-4 form (1+idio/100) | 2.1259 | 2.1915 | Dropped — worse on both |
| Curve + maturity (age) | 2.1169 | 2.1736 | Dropped — worse on both |
| Curve + category leadership (share) | 2.1114 | 2.1592 | Dropped — worse on both |
| Curve + chain breadth (+2%/chain) | 2.1053 | 2.1686 | Dropped — worse on both |
| Curve + spike discount, k=−1 | 2.0927 | 2.1257 | KEPT — beats curve alone on both |
| Free regression, curve + idio + chains | 2.0794 | 2.0686 | Best held-out — NOT applied raw |

## Why the free regression is not applied raw

Its growth slope is −6.24 per unit idio/100. Applied raw it spans 0.02–6.5
across the clamped idio range and ranks a protocol down 73% in a week
(anemoy-capital, TVL $27.9M) 4th and a shrinking protocol (b14g, −28.5%) 3rd.
That is a mean-reversion artifact, not a ranking. The model applies the
direction at one-sixth strength (k = −1, span 0.55–1.35), which still beats
the curve alone on both tests. The k-grid is monotone (k=0: 2.1072/2.1557;
k=−1: 2.0927/2.1257; k=−3: 2.0717/2.0782; k=−6: 2.0606/2.0409), so no blind
test pins k — k = −1 is the stated conservative choice, not a fitted value.

## Launch odds: tested, dropped

Logistic fit on age + log TVL predicting "has a token" over all 758
protocols: leave-one-out log-loss 0.6842 against the base rate's 0.6884,
AUC 0.608 — barely better than guessing. Its age coefficient is POSITIVE:
the share of protocols with a token RISES with age (under 6 months 26%,
6–12 months 40%, 1–2 years 38%, 2–3 years 55%, 3 years and over 79%).
No "odds fall with age" claim is made and no odds term is applied.

## Peer-set sensitivity (checked, not used)

Fitting the curve without CEX peers (119) gives slope 0.4721, LOO 2.0848 /
WF 2.1256 for the curve alone, but its full idio+chains form is worse on
both tests (LOO 2.1116, WF 2.2872) than the all-128 form. Same-kind peers
only (92) are worse still in full form. The curve is fitted on all 128
tokenized peers: the choice was fixed before the tests, not picked after
seeing them.

## Coverage (snapshot as_of 2026-11-14, 758 protocols)

Ranked 198 = 40 watchlist + 138 below floor + 20 above floor. Set aside:
416 already have a token on record; 144 record no token but are not
launches (128 in an excluded category — Bridge 28, CEX 42, Canonical
Bridge 15, Liquid Staking 38, Liquid Restaking 3, Restaked BTC 2 — plus 11
versioned pools and 5 wrapped/staked-named products). 198 + 416 + 144 = 758.

## Resulting board (reference implementation)

Top 10: Steakhouse $51.1M, Sentora Curator $48.8M, Veda $41.2M, Gauntlet
$35.3M, USDD $30.4M, Nonce Capital $22.9M, Bittensor dTAO $19.4M, Upshift
$19.2M, Polymarket International $17.6M, OnRe $17.2M. Last:
monolith-market $1.3M. Curve multiples: 0.667x at $5M TVL down to 0.033x
at $2.76B. Full reference board: `analysis/board_ref.json` (Python,
independent of the TypeScript entry — the parent cross-checks Node's
board.json against it: 0 mismatches expected).
