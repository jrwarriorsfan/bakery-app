-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- Only adds a "ticked off" mark to order items, starting un-ticked; existing orders are not changed.
alter table order_items add column if not exists done boolean not null default false;
