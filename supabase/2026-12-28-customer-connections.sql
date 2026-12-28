-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- Only adds two empty columns; existing customers are not changed.
alter table customers add column if not exists instagram text;
alter table customers add column if not exists facebook text;
