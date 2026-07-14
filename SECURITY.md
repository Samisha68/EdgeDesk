# EdgeDesk — Security Review

**Scope.** EdgeDesk deploys an Anchor prediction registry at
`2GbTP6bVAPVZt7EUu5doNtZhBjcdNJEzWBRtzoujwezR`. Wallets sign immutable prediction
commitments; settlement invokes TxLINE's deployed program
(`6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J`) through CPI. No funds or tokens move.

The Rust program now requires a dedicated account-constraint and property-testing audit
before any mainnet use. Current deployment is hackathon devnet only.

## Verified good
- **SQL is fully parameterized** — every query uses `$1,$2…` placeholders; no string
  interpolation of user input. No injection surface.
- **No secrets reach the client** — the only `NEXT_PUBLIC_*` value is the public devnet
  RPC URL. TxLINE tokens, the DB password, and the devnet keypair live in
  `.env.local` / `worker/.secrets/`, both gitignored, read server-side only.
- **No `eval` / `child_process` / dynamic code execution.**
- **No value movement** — challenge transactions create program accounts and update
  reputation only; there is no token transfer, escrow, or custody.
- **Wallet-authenticated commitments** — callers can no longer submit a wallet address
  string through an unsigned HTTP endpoint.
- **Fixed CPI target** — settlement rejects any program other than the TxLINE program ID
  and checks that return data came from that program.
- **Proof bound to the prediction** — settlement parses TxLINE `validate_stat` data and
  requires the committed fixture, participant score key, full-match period, `> 0`
  predicate, and timestamp-derived daily-root PDA before CPI.

## Fixed in this review
| Sev | Issue | Fix |
|---|---|---|
| Low | `lib/verify.ts` loaded the full devnet **secret key** just to read its pubkey for the sim fee-payer | Use a known-funded **public** key (`SOLANA_SIM_PAYER` env, hardcoded fallback); never load a secret key into the web process |
| Low | `/api/verify` passed `comparison` + numeric params to the on-chain predicate without validation | Whitelist `comparison ∈ {greaterThan,lessThan,equalTo}`; require finite numbers |

## Open — harden before mainnet (fine for a devnet demo)
| Sev | Issue | Fix |
|---|---|---|
| Med | Postgres connections use `ssl: { rejectUnauthorized: false }` (`lib/db.ts`, `worker/src/db.ts`) — accepts any cert, MITM-able | Pin Supabase's CA certificate instead of disabling verification |
| Med | `/api/settle` and `/api/verify` are unauthenticated and run expensive on-chain sims — abuse → RPC/API cost + DB writes | Rate-limit; move autonomous settlement into the worker; keep `/api/verify` demo-only |
| Med | App connects as the Postgres **superuser** (`DATABASE_URL`) — broad blast radius if env leaks | Use Supabase RLS + a least-privilege role / the service key server-side only |
| Med | Fixture registration trusts one authority wallet for kickoff/team metadata | Verify fixture metadata through TxLINE `validate_fixture`, or use a governed multisig |
| Med | Reveal secrets live in browser local storage | Keep the displayed backup flow; add encrypted cross-device recovery only if it cannot reveal choices early |

## Not in scope
No user funds, no custody, no real-money settlement, no mainnet — devnet play-data only.
