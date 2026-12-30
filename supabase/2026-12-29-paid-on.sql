-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- Only adds an empty column: the day an order was marked paid. Existing orders are not changed;
-- ones already paid count on their due date.
alter table orders add column if not exists paid_on date;
