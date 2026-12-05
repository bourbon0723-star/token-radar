# token-radar — Scope

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/bourbon0723-star/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/bourbon0723-star/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Scope** is an offline token launch radar built for make.fun's “Build the best token launch radar” bounty. Its dark radar console ranks 200 protocols that **record no token**, covers all 40 watchlist records, and adds 160 candidates below the watchlist floor. The sealed snapshot is dated **2026-11-14**; this is a reproducible research view, not a live market feed.

## Run it

Node **22.18 or later**, standard library only. Nothing to install. Obtain `input/snapshot.json` from the competition kit and run:

```sh
node main.ts --input ../token-radar-01-kit/input/snapshot.json --output out
open out/dashboard/index.html
```

Use a fresh or empty output directory. In the competition container, `node main.ts` reads `/input/snapshot.json` and writes `/output`. `MAKEFUN_OUTPUT_DIR` is also supported. The program writes `board.json`, `data.js`, `dashboard/`, `screenshots/`, and a canonical `dossier.json` using the unmodified kit library.

## The value thesis

The anchor is learned from the snapshot, never assigned by protocol name. Positive reported market-cap/TVL observations from token-recorded protocols, excluding CEX, give a global median and a median for each category. Sparse categories shrink toward the global median with five pseudo-observations; category anchors are bounded to one-quarter through four times the global median.

```text
w        = n / (n + 5)
A        = clamp(w × category_median + (1 − w) × global_median,
                 global_median / 4, global_median × 4)
growth   = 1 + 0.35 × tanh(clamp(change_7d, −80, 200) / 50)
size     = min(log1p(TVL / 5,000,000) / log1p(200), 1)
maturity = 1 + 0.40 × min(age_days, 1460) / 1460 × size
breadth  = 1 + 0.08 × log2(clamp(distinct_chain_count, 1, 8))
value    = clamp(round(TVL × A × growth × maturity × breadth), 1, 10^14)
```

Missing growth and missing listing age are neutral, each with a multiplier of exactly 1. Age uses UTC dates relative to `as_of`, never today's date. The complete method, constants, candidate selection, calibration ledger and limitations are visible under **Model method / 模型方法**. The browser and Node execute the same `dashboard/engine.js`.

The board contains all watchlist records plus the top 160 eligible subfloor candidates by this model. Generic record rules exclude exchanges, canonical wrappers and version-suffixed records from the extra set; the method panel lists the exact exclusions. All ties use slug code-unit order. The **Live token** view keeps all 416 token-recorded records separate and shows the snapshot's own market cap, or “Unreported”.

This is a conditional **market-cap** estimate, not FDV, launch probability, expected reward, or a farmer's allocation. Listing history is only a proxy for operating age. Token flags are a record, not independent verification. Calibration contains correlated records and survivorship bias; TVL is not revenue.

## Use the console

- Sort rank, implied value, TVL, seven-day TVL change, age or name in either direction. Missing observations stay last.
- Combine chain selections (OR within chains), category, watchlist, minimum TVL and name/slug search (AND across filters).
- Open any protocol for its ten snapshot fields, exact values, model multipliers, calibration sample count, and six farm steps.
- Inspect the separate live-market view and the full model method. Search and filters are shareable as local URL fragments.

Farm plans derive from category, chain, TVL and listing age. Each includes a fresh-wallet safety check, a category-specific position and exit test, a holding plan, an official points-page check, and a farm log. Every step states cost and time. Budgets are conservative planning amounts, not fee quotes or evidence of eligibility. The snapshot establishes no rewards program; inaccessible or unsupported actions must be skipped.

## Validation and screenshots

```sh
node scripts/model-check.mjs ../token-radar-01-kit/input/snapshot.json
node scripts/render.mjs ../token-radar-01-kit/input/snapshot.json
node main.ts --input ../token-radar-01-kit/input/snapshot.json --output out-a
node main.ts --input ../token-radar-01-kit/input/snapshot.json --output out-b
node scripts/verify.mjs out-a out-b ../token-radar-01-kit/input/snapshot.json
```

The developer capture script requires an existing Google Chrome installation on macOS. It uses the Chrome DevTools Protocol directly, tests the controls, and captures the actual static page at 1280×800. PNG scanlines are losslessly recompressed to meet the requested 300–350 KB budget; pixel content is unchanged. It never supplies mock screenshot data. The entrypoint itself never starts a browser or accesses the network.

| Screenshot | Actual view |
| --- | --- |
| `screenshots/1-board.png` | Default ranked board, cover by filename order |
| `screenshots/2-detail.png` | Rank 1 detail drawer open |
| `screenshots/3-filtered.png` | Solana chain filter active |

![Scope ranked board](screenshots/1-board.png)

`scripts/verify.mjs` prints the seven local gate rows and compares both complete output trees byte for byte. The server's sealed scorer is not included in this kit; these are local validations, followed by the official CLI pre-submit check. No submission command is run by these scripts.

## License

MIT. `vendor/makefun-board.ts` is the kit's library, preserved byte for byte. The entrypoint, model integration, shared model engine, dashboard, and QA scripts were authored for this entry.

---

<sub>Built for [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
