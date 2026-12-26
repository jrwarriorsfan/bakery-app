-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- Adds the private calendar link. Existing orders are not changed.

-- one secret link per account; only the owner can see or replace it
create table if not exists public.calendar_links (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  key uuid not null unique default gen_random_uuid()
);
alter table public.calendar_links enable row level security;
revoke all on public.calendar_links from anon, authenticated;
grant select, insert, update on public.calendar_links to authenticated;
drop policy if exists "own calendar link" on public.calendar_links;
create policy "own calendar link" on public.calendar_links for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- What the calendar may show to someone holding the link: day, name and items, nothing else.
-- A wrong or replaced link gets no rows. The 12 hours keep today's orders on until the day is over in every US time zone.
create or replace function public.calendar_orders(link uuid)
returns table (id uuid, due_date date, customer text, items text)
language sql stable security definer set search_path = ''
as $$
  select o.id, o.due_date, o.customer_name::text,
    (select string_agg(i.quantity || '× ' || i.item_name, ', ' order by i.id) from public.order_items i where i.order_id = o.id)
  from public.orders o
  where exists (select 1 from public.calendar_links l where l.key = link)
    and o.due_date >= ((now() at time zone 'UTC') - interval '12 hours')::date
  order by o.due_date, o.id
$$;
revoke all on function public.calendar_orders(uuid) from public;
grant execute on function public.calendar_orders(uuid) to anon, authenticated;
