# EdgeDesk Backlog

## Submission Blockers

- [x] Bind TxLINE settlement proof fields to the challenge fixture, selected participant score stat, full-match period, `greaterThan`, threshold `0`, and timestamp-derived root PDA.
- [ ] Add the remaining exhaustive Anchor instruction/account-constraint matrix. Rust proof mutation tests and a live adversarial devnet lifecycle pass; full local-validator coverage remains.
- [x] Add UI and worker reconciliation for mark-revealed, cancellation, and expiration.
- [ ] Finalize the recorded two-wallet challenge `FT8LEbSx1K79asQhR4yMQ1xX1EccjZQox72LVPSZWbi4` after fixture `18237038` finishes. The worker checked it before kickoff on 2026-07-14 and correctly left it pending with zero errors. Create, accept, both reveals, recovery retry, and confidence locks already pass on devnet.
- [ ] Activate the continuously hosted worker from `render.yaml`. The frontend is live on Vercel and the worker image, secret inputs, structured logs, retry loop, and `/healthz` readiness endpoint are implemented and locally verified. Render activation is blocked on an authenticated Render account and secret entry; no authenticated dashboard session is currently available.

## Submission Quality

- [x] Complete Integrity Explorer evidence: commitment hash, predicate, TxLINE root, proven value, and settlement/finalization transaction signatures. Root and signatures are decoded from immutable settlement transactions when present; pending challenges say so explicitly.
- [x] Add wallet challenge history and locked-confidence visibility.
- [x] Make fixture bootstrap and authority registration idempotent.
- [ ] Remove or isolate legacy settlement APIs and stale trading-terminal copy.
- [x] Add worker structured logs, non-overlapping retry loop, per-challenge isolation, and health endpoint.
- [ ] Run mobile, accessibility, wallet rejection, reload, and missing-secret QA.

## Post-Hackathon

- [ ] Verify fixture metadata through TxLINE.
- [ ] Replace full program-account scans with indexed events/account filters.
- [ ] Add more propositions through a versioned proposition schema.
- [ ] Add encrypted cross-device reveal-secret recovery without early disclosure.
- [ ] Perform a mainnet-grade audit, least-privilege database setup, and certificate pinning.
