# EdgeDesk

**Verifiable World Cup prediction challenges for friends.** Two wallets make hidden
predictions, commit them on Solana before kickoff, reveal after both are locked, and
build permanent reputation from TxLINE-proven match outcomes.

> Superteam × TxODDS World Cup Hackathon · Solana devnet · no wagering or tokens.

## Why Solana

EdgeDesk's Anchor program owns authorship, deadlines, commitments, settlement state,
confidence budgets, and reputation. Supabase indexes fixtures and odds but is not the
authority for challenges. TxLINE's `validate_stat` instruction is invoked by CPI, and
the program accepts only return data produced by the fixed TxLINE program ID.

Program: [`2GbTP6bVAPVZt7EUu5doNtZhBjcdNJEzWBRtzoujwezR`](https://explorer.solana.com/address/2GbTP6bVAPVZt7EUu5doNtZhBjcdNJEzWBRtzoujwezR?cluster=devnet)

## User flow

1. Open an upcoming match and enter a friend's wallet.
2. Choose whether a team will score and commit 25, 50, 75, or 100 confidence.
3. Share the challenge link. The invited wallet commits independently.
4. Both wallets reveal after both commitments are immutable.
5. The worker submits TxLINE's match proof through the Anchor program.
6. Confidence raises or lowers each wallet's permanent reputation.

Reveal secrets remain in browser storage and are shown once as a backup. EdgeDesk
cannot recover a lost secret or alter a committed choice.

## Architecture

- **App:** Next.js 14, React, TypeScript, Tailwind, Solana Wallet Adapter.
- **Program:** Anchor 0.31.1 / Rust. Profile, fixture, challenge, and prediction PDAs.
- **Oracle:** TxLINE `validate_stat` CPI against daily scores Merkle-root accounts.
- **Worker:** TxODDS ingest, fixture bootstrap, permissionless settlement/finalization.
- **Cache:** Supabase Postgres for matches, odds, events, and legacy agent calls.

The CPI deployment gate is verified on devnet for both a true and false predicate:
approximately 194.6k compute units and an 823-byte transaction.

## Run

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Build and test the program:

```bash
cargo test
anchor build
pnpm -C worker spike:cpi
pnpm -C worker acceptance:devnet
```

Initialize the deployed program and register upcoming database fixtures:

```bash
pnpm -C worker bootstrap:program
```

Run ingestion and on-chain settlement:

```bash
INGEST_INTERVAL_S=30 pnpm -C worker start
```

Run one idempotent ingest/settlement pass (useful immediately after a fixture finishes):

```bash
pnpm -C worker settle:once
```

The worker exposes `/healthz` on `PORT` and includes `Dockerfile.worker` plus a
`render.yaml` blueprint. Hosted settlement credentials are supplied only as secret
environment variables; the container never includes local keypair or TxLINE files.

The live devnet trust-boundary probe accepts the exact fixture/team score proof and
rejects proofs for a different fixture or participant. A two-wallet acceptance run
also verifies commit, invited acceptance, both reveals, confidence locks, idempotent
reconciliation, and rejection of wrong-wallet and invalid-reveal attempts.

The Integrity Explorer reads commitments and prediction state directly from program
accounts. After settlement, it decodes the TxLINE daily-root account and settlement
and finalization signatures from the immutable Solana transactions. Transaction-history
RPC throttling never hides the authoritative challenge account state.

## Trust boundaries

- Fixture registration is controlled by the configured authority for this hackathon.
- Predictions require wallet signatures and cannot be edited after creation.
- Settlement has no EdgeDesk admin override; invalid or unavailable proofs stay pending.
- Real funds, custody, escrow, tokens, NFTs, and mainnet are out of scope.

See [SECURITY.md](./SECURITY.md) for remaining deployment hardening.
