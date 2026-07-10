-- Which side is Participant 1 (needed to map "home to score" -> the right stat key).
alter table matches add column if not exists participant1_is_home boolean;
