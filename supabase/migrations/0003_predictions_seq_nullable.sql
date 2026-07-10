-- The engine makes calls during a match, before the settling score-update
-- sequence exists. seq is resolved at settle time, so allow it to be null.
alter table predictions alter column seq drop not null;
