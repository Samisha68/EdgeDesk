# EdgeDesk — Design System

Derived from the **benji.org/family-values** editorial language (simplicity, fluidity, delight; clean type, generous whitespace, horizontal-rule dividers, one readable column), translated for a **dark-first football markets terminal**.

**Memorable thing:** *a calm, editorial trading desk for football — data you can trust, laid out like a good sports broadsheet, not a noisy crypto dashboard.*

## Typography
- **Display / headings — serif** (`Fraunces`, editorial, with system-serif fallback). Evokes the sports broadsheet + benji's editorial warmth. Used for page titles and section leads.
- **UI / body — clean sans** (`ui-sans-serif, system-ui`). benji-style, unobtrusive.
- **Data / numbers — mono** (`ui-monospace`, tabular-nums). Odds, scores, hashes, tickers.
- Hierarchy comes from size + serif/sans contrast, not weight-spam. Tight leading on display, roomy on body.

## Color (dark-first)
| Token | Hex | Use |
|---|---|---|
| `--bg` | `#0a0d0c` | near-black, faint green undertone (pitch at night) |
| `--panel` | `#0f1512` | surfaces |
| `--panel-2` | `#141b17` | raised surfaces, inputs |
| `--border` / `--line` | `#202a24` / `#1b241f` | hairline borders + editorial rules |
| `--text` | `#e8ece9` | soft near-white (not pure white) |
| `--muted` | `#8a948d` | secondary |
| `--accent` / `--up` | `#3ecf8e` | pitch green — brand, positive, live, proven |
| `--down` | `#ff6b5e` | warm coral — negative/miss |
| `--warn` | `#f2b134` | amber — caution/pending |

Green is the signature (football + "proven"). One accent, used with restraint.

## Layout
- **Editorial spacing.** Generous vertical rhythm; let content breathe. Prose columns cap at ~760px.
- **Rules, not boxes.** Horizontal hairline rules (`--line`) divide sections; reserve bordered panels for data density.
- **Dense only where it earns it** — match tiles, tables, tickers stay compact; everything around them is calm.

## Components
- **panel** — `--panel` bg, 1px `--border`, 10px radius, honest padding.
- **pill / chip** — small, hairline, mono; semantic color for state (proven/hit = green, miss = coral, pending = amber).
- **button (primary)** — pitch green, black text; (ghost) — panel + hairline.

## Motion
Subtle only — gentle fades, a slow live-pulse dot, a soft flash on new data. Delight, never noise.
