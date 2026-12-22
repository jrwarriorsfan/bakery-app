-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- Only adds an empty column; existing customers are not changed.
alter table customers add column if not exists allergies text;
