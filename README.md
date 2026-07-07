# EdgeDesk

**The trading terminal for live football markets.** EdgeDesk reads live odds (TxODDS),
detects tradable signals, and **timestamps every call on Solana the moment it's made**,
then settles it against the real result. Each call is independently verifiable.

> Superteam × TxODDS World Cup Hackathon · Track: Trading Tools & Agents. Solana devnet.
> Not a sportsbook, not a betting bot — analytics + verifiable signals only.

## Status

Day 1 scaffold: runnable Next.js terminal on deterministic mock data (live matches,
odds sparklines, signal feed with on-chain attest/settle chips, match detail with odds
chart + event markers, and a track-record leaderboard). TxODDS + Solana + Supabase wire
in over the following days.

## Stack

- **Frontend:** Next.js 14 (App Router) + React 18 + TypeScript + Tailwind. Wallet via `@solana/wallet-adapter` (Phantom).
- **Worker** (`/worker`): standalone Node service — ingest, signal engine, attest + settle. Replay mode for demos.
- **DB:** Supabase (Postgres + Realtime). Migration in `supabase/migrations`.
- **Chain:** Solana devnet, Memo-program attestation (no Anchor).

## Run locally

```bash
pnpm install
cp .env.example .env.local   # fill in as services come online
pnpm dev                     # http://localhost:3000
```

Worker (later days):

```bash
cd worker && pnpm install
pnpm replay                  # re-stream a recorded match
```

## Deploy (public URL)

Frontend deploys to Vercel from this repo root (zero config — it's a standard Next app).
1. Push to GitHub.
2. Import the repo at vercel.com/new.
3. Add env vars from `.env.example` as they come online.

## Layout

```
app/            Next routes: / (landing), /terminal, /match/[id], /leaderboard
components/      MatchTile, OddsChart, SignalCard, StatusChip, WalletButton, Sparkline
lib/            types, implied-probability math, mock data, signal rules
worker/          ingest + signal engine + attest/settle (skeleton) + replay
supabase/        Postgres migration
docs/            (private, gitignored) plan
```

See `docs/PLAN.md` for the full build plan and the settlement/attestation design.
