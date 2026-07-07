-- EdgeDesk schema v2 (post-review). Run against Supabase Postgres.

create table if not exists users (
  id          uuid primary key default gen_random_uuid(),
  wallet      text unique not null,
  created_at  timestamptz not null default now()
);

create table if not exists matches (
  id          text primary key,
  home_team   text not null,
  away_team   text not null,
  competition text not null default 'World Cup 2026',
  kickoff     timestamptz,
  status      text not null default 'scheduled',   -- scheduled|live|ht|ft|suspended
  minute      int,
  home_score  int not null default 0,
  away_score  int not null default 0,
  updated_at  timestamptz not null default now()
);
create index if not exists idx_matches_status on matches (status);

-- append-only hot table; rolling windows rehydrate from here on worker boot
create table if not exists odds_snapshots (
  id         bigserial primary key,
  match_id   text not null references matches(id),
  book       text not null,
  market     text not null,                        -- '1x2' | 'ou_2_5' | ...
  ts         timestamptz not null default now(),
  minute     int,
  home       numeric, draw numeric, away numeric,
  over       numeric, under numeric,
  p_home     numeric, p_draw numeric, p_away numeric,  -- de-vigged
  overround  numeric
);
create index if not exists idx_odds_match_market_ts on odds_snapshots (match_id, market, ts desc);

create table if not exists match_events (
  id        bigserial primary key,
  match_id  text not null references matches(id),
  ts        timestamptz not null default now(),
  minute    int,
  type      text not null,                         -- goal|red_card|penalty|sub|var|kickoff|ht|ft
  team      text,
  detail    text
);
create index if not exists idx_events_match_ts on match_events (match_id, ts desc);

-- signals: settleable 'call' or feed-only 'observation'
create table if not exists signals (
  id            uuid primary key default gen_random_uuid(),
  match_id      text not null references matches(id),
  ts            timestamptz not null default now(),
  minute        int,
  rule          text not null,
  kind          text not null default 'observation',  -- call|observation
  severity      text not null default 'info',
  market        text,
  book          text,
  message       text not null,
  claim_text    text,                                 -- falsifiable claim (calls)
  call_outcome  text,                                 -- home|draw|away (calls)
  p_at_fire     numeric,
  data          jsonb not null default '{}',
  explanation   text,
  -- dedup: one signal per rule/market per minute-bucket per match
  minute_bucket int,
  -- on-chain attest
  payload_hash  text unique,
  attest_sig    text,
  attest_slot   bigint,
  attest_status text default 'pending',               -- pending|confirmed|failed
  -- settlement
  settle_state  text default 'pending',               -- pending|hit|miss|void|unresolved
  settled_at    timestamptz,
  settle_sig    text
);
create index if not exists idx_signals_ts on signals (ts desc);
create index if not exists idx_signals_match_ts on signals (match_id, ts desc);
create unique index if not exists uniq_signal_dedup
  on signals (match_id, rule, market, minute_bucket);

-- nice-to-have (deferred): user strategies + alerts
create table if not exists strategies (
  id          uuid primary key default gen_random_uuid(),
  wallet      text not null,
  name        text not null,
  config      jsonb not null,
  active      boolean not null default true,
  chain_sig   text,
  created_at  timestamptz not null default now()
);
create index if not exists idx_strategies_wallet on strategies (wallet);

create table if not exists alerts (
  id          uuid primary key default gen_random_uuid(),
  strategy_id uuid not null references strategies(id),
  match_id    text not null references matches(id),
  signal_id   uuid references signals(id),
  ts          timestamptz not null default now(),
  message     text not null,
  chain_sig   text,
  seen        boolean not null default false
);
create index if not exists idx_alerts_strategy_ts on alerts (strategy_id, ts desc);
