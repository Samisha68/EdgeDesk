# EdgeDesk Design System

EdgeDesk is a light, editorial football companion for friend prediction challenges. It combines the pacing and whitespace of Benji-style editorial design with the immediacy of a live match centre.

**Memorable thing:** two friends taking opposite sides of a match should feel exciting before the blockchain becomes visible.

## Visual Thesis

Matchday broadsheet: warm paper, confident type, vivid football color, strong team identity, and proof that unfolds only when the user asks why.

The interface is not a terminal, sportsbook, crypto dashboard, or corporate landing page. It is an active product surface. Every first viewport prioritizes the match, its state, and the next user action.

## Typography

- **Display:** Fraunces. Used for match stories, scores, proposition questions, and page leads.
- **UI and body:** Instrument Sans. Used for navigation, actions, explanations, and compact data.
- **Numbers:** Instrument Sans with `font-variant-numeric: tabular-nums`. Monospace is reserved for hashes and addresses only.
- Headlines use tight line-height but never negative letter spacing. Compact controls use smaller, steady type.

## Color

| Token | Value | Use |
|---|---:|---|
| `--paper` | `#F7F7F2` | primary background |
| `--surface` | `#FFFFFF` | controls and repeated match items |
| `--ink` | `#142019` | primary text |
| `--muted` | `#657068` | supporting text |
| `--line` | `#DDE2DC` | editorial rules |
| `--forest` | `#0E5C3A` | brand, primary actions |
| `--grass` | `#22A865` | live and verified states |
| `--lime` | `#DDF65A` | selective matchday energy |
| `--coral` | `#F06449` | misses, opposing tension, urgent states |
| `--blue` | `#2957C8` | links and neutral information |
| `--night` | `#10251B` | immersive score bands |

Color is balanced rather than monochrome. Green anchors football and verification; coral creates competitive tension; blue handles neutral information. Lime is rare and never used as a decorative gradient.

## Layout

- Mobile-first, one clear reading path.
- Content width is `1180px`; prose width is `680px`.
- First viewports always contain real match or challenge state and a clear next action.
- Page sections are unframed and separated by whitespace or rules. Cards are for repeated matches, participants, and framed actions only.
- Desktop uses editorial asymmetry: primary match story at two-thirds width, contextual data at one-third. Mobile collapses to the story order.

## Components

- **App header:** wordmark, primary navigation, wallet action. Mobile uses a fixed icon navigation bar.
- **Team mark:** flag, two-letter mark, and team color field. It provides identity even when licensed crest/player media is unavailable.
- **Match card:** competition, state, teams, score or kickoff, and one contextual action. It never begins with odds.
- **Match stage:** immersive `--night` band for score, clock, and the emotional match hierarchy.
- **Challenge stage:** proposition, two opposing predictions, progress rail, and the one action available now.
- **Proof disclosure:** friendly summary first; account addresses, commitments, roots, and signatures in expandable evidence rows.
- **Buttons:** 6px radius. Primary forest fill, secondary white with line, destructive coral. Icon-only controls require tooltips.
- **Status chips:** short human labels such as Live, Waiting for friend, Ready to reveal, Verified. Technical enum names are not user-facing.

## Motion

- 160-220ms transitions for hover, press, disclosure, and route-level content arrival.
- Live dots use a soft pulse; scores and status changes use a brief highlight.
- Match lists enter with a short stagger only on first load.
- Respect `prefers-reduced-motion`; no looping decorative movement beyond live state.

## Content Rules

- Say what the person should do before explaining how Solana works.
- Use “prediction” and “challenge,” not “call,” “terminal,” or “settlement gate” in primary UI.
- Reveal technical evidence gradually under “Why this result?”
- Empty states point to a real next action and never leave the first viewport visually vacant.

## Risks Worth Taking

- **Editorial display type inside an app:** creates warmth and memory, but is limited to high-emotion text so repeated controls stay fast.
- **Dark match stages inside a light product:** gives live moments focus without returning to a dark dashboard.
- **Country-color team fields:** provides identity without pretending unofficial crests or player images are authoritative.

## Asset Policy

Use official or licensed team crests and player photography when the fixture feed supplies stable media rights and URLs. Until then, use country flags, team-color marks, and event-driven graphics. Never present generated player likenesses as real squad imagery.
