-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- Adds "amount paid so far". Orders already marked paid are filled in with their full price.
alter table orders add column if not exists amount_paid numeric;
update orders set amount_paid = price where paid and price is not null and amount_paid is null;
