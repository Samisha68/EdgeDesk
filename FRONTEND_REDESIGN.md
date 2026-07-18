# Frontend Redesign Plan

## 1. Current UX Problems

- “Terminal,” “desk,” monospace labels, dark panels, and raw states frame the product as developer tooling.
- Matches are data rows without a dominant score, team identity, live clock, or narrative.
- All panels have similar weight, so users cannot tell what matters now.
- Challenge pages read as blockchain receipts instead of a social contest.
- Solana and TxLINE vocabulary appears before users understand the action or result.
- Mobile removes navigation and stacks large bordered panels without improving task flow.
- Empty and loading states leave most of the viewport blank.
- Odds are introduced as the product rather than supporting prediction context.

## 2. Visual Direction

Use a light matchday-editorial system: warm paper, strong serif headlines, crisp sans-serif controls, vivid team color, and selective dark score stages. The Benji influence appears in whitespace, rules, typography, and gradual disclosure, while match clocks, event rails, opposing colors, and state motion keep it active.

## 3. Information Architecture

Primary navigation:

1. **Matches:** live, upcoming, and finished fixtures.
2. **Challenges:** reached from match and profile context; no separate empty dashboard for MVP.
3. **Rankings:** on-chain reputation and records.
4. **Verify:** Integrity Explorer and result evidence.

Secondary navigation contains the autonomous agent demo. Wallet profiles are reached from the wallet control, rankings, and challenge participants.

## 4. Design System

- Fraunces display, Instrument Sans UI/body, tabular sans numbers.
- 4px base with primary intervals of 8, 12, 16, 24, 32, 48, and 72px.
- Maximum content width 1180px; touch targets at least 44px.
- Cards have 6px radius and are only used for repeated or framed interactive items.
- Forest green primary, grass live/verified, coral tension/error, blue information, rare lime highlight.
- Shared components: app shell, mobile nav, team mark, match card, state badge, score stage, event timeline, prediction duel, progress rail, evidence disclosure, metric strip, and empty state.

## 5. Lively Match Experience

- Score and match clock dominate live fixtures.
- Team flags and color fields create instant sides.
- Live status pulses softly and event/momentum changes briefly highlight.
- Timeline events use familiar football symbols and plain-language summaries.
- Odds become “match outlook,” visualized as supporting confidence bars.
- Challenge states read as a progressing contest: invited, committed, revealed, awaiting result, verified.

## 6. Redesign Scope

- Global shell and navigation
- Matches feed (`/terminal`, renamed in UI to Matches)
- Match detail and challenge composer
- Shared challenge lifecycle
- Leaderboard and wallet profile
- Integrity Explorer
- Agent page
- Loading, empty, error, disconnected wallet, and mobile states

## 7. Implementation Sequence

1. Replace tokens, typography, shell, navigation, status, and team identity primitives.
2. Rebuild matches feed around score hierarchy and state groups.
3. Rebuild match detail around score stage, event story, outlook, and challenge action.
4. Rebuild challenge lifecycle as a prediction duel with one clear next action.
5. Restyle rankings, profile, proof, and agent surfaces with gradual technical disclosure.
6. Verify TypeScript, production build, desktop/mobile screenshots, overflow, loading states, and console output.
