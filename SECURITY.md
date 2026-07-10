# EdgeDesk — Security Review

**Scope.** EdgeDesk does **not** deploy its own Solana program — it calls TxLINE's
already-deployed program (`6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J`) read-only
via `validateStat` (transaction *simulation*, no funds move, no user signs value). So
this review targets our **client integration**: transaction construction, proof
handling, secret management, API surface, and the database layer.

> Note: `qedgen/solana-skills` (formal verification of Rust/Anchor *programs*) does not
> apply here — there is no Rust program of ours to verify.

## Verified good
- **SQL is fully parameterized** — every query uses `$1,$2…` placeholders; no string
  interpolation of user input. No injection surface.
- **No secrets reach the client** — the only `NEXT_PUBLIC_*` value is the public devnet
  RPC URL. TxLINE tokens, the DB password, and the devnet keypair live in
  `.env.local` / `worker/.secrets/`, both gitignored, read server-side only.
- **No `eval` / `child_process` / dynamic code execution.**
- **Read-only on-chain** — settlement is a `.view()`-style simulation; no value moves.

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

## Not in scope
No user funds, no custody, no real-money settlement, no mainnet — devnet play-data only.
