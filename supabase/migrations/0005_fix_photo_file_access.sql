-- Fixes hosts not being able to see (or delete) the photo files in their own
-- albums: photos showed as "Unavailable".
--
-- The two rules below compared the file's path with the album id, but wrote
-- the path as just "name". Inside the lookup on albums, Postgres read that as
-- the album's own name column, so the rule never matched. It now says
-- "objects.name", the file's path.
-- Run once in Supabase Dashboard -> SQL Editor. Safe to run more than once.

drop policy if exists "Hosts read photo files in their albums" on storage.objects;
drop policy if exists "Hosts delete photo files in their albums" on storage.objects;

create policy "Hosts read photo files in their albums"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and exists (
      select 1 from public.albums a
      where a.id::text = (storage.foldername(objects.name))[1]
        and a.host_id = (select auth.uid())
    )
  );

create policy "Hosts delete photo files in their albums"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'photos'
    and exists (
      select 1 from public.albums a
      where a.id::text = (storage.foldername(objects.name))[1]
        and a.host_id = (select auth.uid())
    )
  );
