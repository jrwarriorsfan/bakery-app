-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- Only adds empty columns; existing recipes are not changed.
alter table recipes
  add column if not exists steps text,          -- one step per line
  add column if not exists oven_temp integer,   -- °F
  add column if not exists prep_minutes integer,
  add column if not exists bake_minutes integer,
  add column if not exists photo_url text;
