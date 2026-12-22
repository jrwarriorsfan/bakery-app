-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- Only adds empty columns; existing recipes are not changed.
alter table recipes
  add column if not exists story text,
  add column if not exists card_photo_url text; -- photo of the original handwritten card
