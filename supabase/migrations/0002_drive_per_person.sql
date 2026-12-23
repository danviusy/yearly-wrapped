-- Lets the host choose, per album, how photos are filed in Google Drive.
--   false (default): <destination folder>/<album name>/
--   true           : <destination folder>/<album name>/<guest name>/
-- Run once in Supabase Dashboard -> SQL Editor, after 0001_init.sql.

alter table public.albums
  add column drive_per_person boolean not null default false;
