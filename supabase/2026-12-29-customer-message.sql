-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- Only adds an empty column; existing orders are not changed.
alter table orders add column if not exists customer_message text;
