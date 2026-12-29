-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- Only adds two empty columns; existing orders are not changed.
alter table order_items add column if not exists flavor text;
alter table orders add column if not exists pickup_time time;
