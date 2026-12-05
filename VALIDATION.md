# Local validation

Validated against the sealed token-radar-01 kit; all 20 manifest SHA-256 values and sizes matched before authoring.

The two complete output trees contain 10 files each and are byte-identical. The program runs under Node v22.23.2 using only the standard library.

| Local gate | Result | Evidence |
| --- | --- | --- |
| dashboard_files | PASS | 4 files / 50820 bytes / no network addresses |
| board_file | PASS | 200 unique snapshot records / 431998 bytes |
| sorted_by_value | PASS | ranks 1..200 exactly once / positive varied descending integers |
| coverage | PASS | 40/40 watchlist / 160 beyond watchlist |
| farm_steps | PASS | six steps per row / 20–600 trimmed characters / cost + time / no URLs |
| screenshots | PASS | 3 complete PNGs / 1280×800 / each 300–350 KB |
| dossier_matches | PASS | byte-identical vendor rebuild / complete source / below 1.5 MiB |

Dashboard source: **50820 bytes**. The dossier contains all four source files without truncation. The vendored dossier library matches the kit byte for byte.

## Browser verification

The installed headless Google Chrome rendered the actual static page at 1280×800. Each image was opened and visually inspected after capture. PNG DEFLATE encoding was adjusted losslessly; decoded pixel scanlines were unchanged.

| Image | Bytes | Dimensions |
| --- | ---: | --- |
| 1-board.png | 335,644 | 1280×800 |
| 2-detail.png | 330,776 | 1280×800 |
| 3-filtered.png | 336,447 | 1280×800 |

Interaction checks: Node/browser exact ranks, integer values and plans; multiplier tolerance 1e-12; drawer with six plans; chain OR multi-select; watchlist; search; category; minimum TVL; six sorts both directions; live separation; model ledger; single viewport layout.

No page exceptions and no network requests. Browser and Node ranks, integer dollar values and farm strings agree exactly; transcendental multiplier comparisons allow 1e-12 for differences between V8 builds.

## Official CLI pre-submit check

The official kit CLI check passed with **zero failed checks**. The bundle contains only the current authoring session, named explicitly with `--session`, `--no-discover` and `--no-family`. Automatically created guardian approval-review logs did not author the entry and are excluded. Declared harness: codex 0.167.0-alpha.3.2; provider: openai; model: gpt-6.1-sol; effort: high.

The CLI checks local intake and transcripts. It does not run the sealed server scorer or judge. Repository ownership, signed entry, pushed commit and duplicate-entry checks are finalized at submission. Public GitHub metadata was separately verified: repository creation 2026-12-05T08:47:50Z, after the opening 2026-11-14T10:00:00Z.

GitHub About is intentionally left for the owner to set in the website, as requested. No login, registration, key generation or submission command was run.
