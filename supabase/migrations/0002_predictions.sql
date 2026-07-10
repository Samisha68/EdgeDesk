-- Predictions: a falsifiable claim on a match stat, settled by on-chain proof.
-- The proof-settled loop: make a prediction -> match resolves -> validateStat
-- proves the outcome -> settle_state becomes hit/miss (never our word).

create table if not exists predictions (
  id            uuid primary key default gen_random_uuid(),
  match_id      text references matches(id),
  fixture_id    bigint not null,
  maker         text not null,                    -- wallet pubkey or 'algo'
  maker_label   text,                             -- display name

  -- the on-chain-provable claim
  seq           int not null,
  stat_key      int not null,
  period        int,
  threshold     int not null default 0,
  comparison    text not null default 'greaterThan',  -- greaterThan|lessThan|equalTo
  claim_text    text not null,                    -- human readable

  created_at    timestamptz not null default now(),

  -- settlement, by proof
  settle_state  text not null default 'pending',  -- pending|hit|miss|void
  proven        boolean,
  on_chain_value int,
  proof_pda     text,
  verified_at   timestamptz
);
create index if not exists idx_predictions_maker on predictions (maker);
create index if not exists idx_predictions_state on predictions (settle_state);
create index if not exists idx_predictions_match on predictions (match_id);
