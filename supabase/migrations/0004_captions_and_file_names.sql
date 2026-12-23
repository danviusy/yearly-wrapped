-- caption        : optional note a guest attaches to a photo.
-- drive_file_name: the name the photo was given in Google Drive, recorded when
--                  it is copied there, so the host's export can list it.
-- Run once in Supabase Dashboard -> SQL Editor, after 0003.

alter table public.photos
  add column caption text check (char_length(caption) <= 300),
  add column drive_file_name text;
