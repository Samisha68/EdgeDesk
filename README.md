# EdgeDesk

**Verifiable World Cup prediction challenges between friends.**

EdgeDesk lets two wallets make private match predictions, lock them before kickoff,
reveal them after both sides have committed, and build a permanent record from
TxLINE-verified results.

Built for the Superteam × TxODDS World Cup Hackathon. EdgeDesk runs on Solana
devnet and does not involve wagering, custody, tokens, or real funds.

## What EdgeDesk does

- Creates head-to-head prediction challenges for upcoming matches.
- Keeps each prediction hidden until both participants have committed.
- Locks confidence at 25, 50, 75, or 100 points.
- Settles results from TxLINE match proofs without an EdgeDesk admin override.
- Builds an on-chain reputation record for every participating wallet.
- Exposes commitments, match evidence, and settlement transactions through the
  Integrity Explorer.

## How it works

1. Open an upcoming fixture and enter a friend's wallet address.
2. Choose whether a team will score and select a confidence level.
3. Sign the commitment and share the generated challenge link.
4. The invited wallet signs its prediction independently.
5. Both participants reveal after the commitments are locked.
6. The settlement worker submits the match proof and finalizes reputation changes.

Reveal secrets are stored in the browser and shown once as a backup. EdgeDesk cannot
recover a lost secret or change a committed prediction.

## Architecture

| Layer | Technology | Responsibility |
|---|---|---|
| Web application | Next.js 14, React, TypeScript, Tailwind CSS | Match discovery, wallet interactions, challenge flows, rankings, and verification |
| On-chain program | Anchor 0.31.1, Rust | Profiles, fixtures, commitments, deadlines, challenge state, confidence, and reputation |
| Match proof | TxLINE `validate_stat` CPI | Verifies the selected participant's full-match score before settlement |
| Worker | Node.js, TypeScript | Fixture ingestion, program bootstrap, proof submission, reconciliation, and finalization |
| Data index | Supabase Postgres | Match, odds, event, and agent-demo indexing; never the authority for challenge state |

The on-chain program accepts settlement return data only from the configured TxLINE
program. If a valid proof is unavailable, the challenge remains pending rather than
falling back to an administrator decision.

## Integrity Explorer

The Integrity Explorer reads challenge and prediction accounts directly from Solana.
For settled challenges, it also displays the TxLINE daily root and the settlement and
finalization transaction signatures. RPC history limits may affect transaction lookup,
but they do not change the authoritative challenge state.

## Local development

### Prerequisites

- Node.js 20 or later
- pnpm
- Rust and Cargo
- Anchor CLI 0.31.1 for program builds
- A configured Solana devnet keypair for on-chain workflows

### Start the web application

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

The default environment points to Solana devnet. Add the Supabase and TxODDS values
from `.env.example` to enable live fixture ingestion and settlement workflows.

## Testing

Run the client tests:

```bash
pnpm test:client
pnpm -C worker exec tsx --test \
  ../tests/address.regression-1.test.ts \
  ../tests/match-state.regression-1.test.ts
```

Build the production web application:

```bash
pnpm build
```

Build and test the Anchor program:

```bash
cargo test
anchor build
```

Run the TxLINE CPI probe and the two-wallet devnet acceptance flow:

```bash
pnpm -C worker spike:cpi
pnpm -C worker acceptance:devnet
```

## Worker operations

Initialize the deployed program and register database fixtures:

```bash
pnpm -C worker bootstrap:program
```

Start continuous ingestion and settlement:

```bash
INGEST_INTERVAL_S=30 pnpm -C worker start
```

Run one idempotent settlement pass:

```bash
pnpm -C worker settle:once
```

The worker exposes `/healthz` on `PORT`. `Dockerfile.worker` and `render.yaml`
provide the deployment configuration. Settlement credentials must be supplied as
secret environment variables and are never included in the container image.

## Security and scope

- Wallet signatures authorize predictions; unsigned API requests cannot create them.
- Commitments cannot be edited after creation.
- Settlement proofs are bound to the fixture, participant, score statistic, period,
  comparison, threshold, and timestamp-derived root account.
- Fixture registration is controlled by the configured devnet authority.
- No funds, tokens, escrow, custody, NFTs, or mainnet deployment are in scope.

See [SECURITY.md](./SECURITY.md) for the security review and remaining hardening work.

## Project status

The devnet MVP and redesigned matchday interface are complete. Desktop and mobile QA,
the production build, and the current client regression suite pass. Hosted worker
activation, final adversarial program coverage, and launch hardening remain before a
sustained public release.

See [TODOS.md](./TODOS.md) for the current delivery backlog.
