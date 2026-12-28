-- Co-hosts, and the photo table kept in Google Drive.
-- Run once in Supabase Dashboard -> SQL Editor, after 0005.
--
-- Who can do what on an album
--   Owner   : the host who created it. Everything.
--   Co-host : joined through the owner's invite link. Can see and remove
--             submissions and change who can upload. Cannot delete the album,
--             cannot change anything about Google Drive, cannot invite others.
--             Those limits are enforced here: only the owner may update or
--             delete an album row, and only the owner may read invite links.
--             The few settings a co-host may change go through the server.

-- The CSV table of an album's photos that the app keeps up to date in Drive.
alter table public.albums
  add column drive_table_file_id text;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.album_members (
  album_id   uuid not null references public.albums (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  -- Copied from the co-host's Google account when they join, so the owner can
  -- see who has access.
  email      text,
  name       text,
  created_at timestamptz not null default now(),
  primary key (album_id, user_id)
);

create index album_members_user_id_idx on public.album_members (user_id);

-- One co-host invite link per album: /join/<token>. Deleting the row turns
-- the link off. Kept out of the albums table so co-hosts cannot read it.
create table public.album_invites (
  album_id   uuid primary key references public.albums (id) on delete cascade,
  token      text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Helper used by the access rules
-- ---------------------------------------------------------------------------

-- True when the signed-in user owns the album or is one of its co-hosts.
-- Takes text because storage rules pass a folder name, which may not be an id.
-- Runs with the definer's rights so that the rules on albums and on
-- album_members can both use it without checking each other in a loop.
create function public.can_manage_album(album text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when album ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then exists (
      select 1
      from public.albums a
      where a.id = album::uuid
        and (
          a.host_id = (select auth.uid())
          or exists (
            select 1 from public.album_members m
            where m.album_id = a.id and m.user_id = (select auth.uid())
          )
        )
    )
    else false
  end
$$;

revoke all on function public.can_manage_album(text) from public, anon;
grant execute on function public.can_manage_album(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke all on public.album_members, public.album_invites from anon, authenticated;

-- Co-hosts are added by the server after it checks the invite link.
grant select, delete on public.album_members to authenticated;
grant select, insert, delete on public.album_invites to authenticated;
grant all on public.album_members, public.album_invites to service_role;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.album_members enable row level security;
alter table public.album_invites enable row level security;

-- Albums: owners and co-hosts can read. Update and delete stay owner-only
-- (the existing "Hosts update/delete their albums" rules are unchanged).
drop policy "Hosts read their albums" on public.albums;
create policy "Owners and co-hosts read albums"
  on public.albums for select to authenticated
  using (
    host_id = (select auth.uid())
    or public.can_manage_album(id::text)
  );

-- Submissions and photos: owners and co-hosts can read and remove.
drop policy "Hosts read submissions to their albums" on public.submissions;
drop policy "Hosts delete submissions to their albums" on public.submissions;
create policy "Owners and co-hosts read submissions"
  on public.submissions for select to authenticated
  using (public.can_manage_album(album_id::text));
create policy "Owners and co-hosts delete submissions"
  on public.submissions for delete to authenticated
  using (public.can_manage_album(album_id::text));

drop policy "Hosts read photos in their albums" on public.photos;
drop policy "Hosts delete photos in their albums" on public.photos;
create policy "Owners and co-hosts read photos"
  on public.photos for select to authenticated
  using (public.can_manage_album(album_id::text));
create policy "Owners and co-hosts delete photos"
  on public.photos for delete to authenticated
  using (public.can_manage_album(album_id::text));

-- Photo files. The first folder of every path is the album id.
drop policy if exists "Hosts read photo files in their albums" on storage.objects;
drop policy if exists "Hosts delete photo files in their albums" on storage.objects;
create policy "Owners and co-hosts read photo files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and public.can_manage_album((storage.foldername(objects.name))[1])
  );
create policy "Owners and co-hosts delete photo files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'photos'
    and public.can_manage_album((storage.foldername(objects.name))[1])
  );

-- Members: you can see your own membership, and an owner can see everyone on
-- their album. You can leave, and an owner can remove anyone.
create policy "See your own membership or your album's co-hosts"
  on public.album_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.albums a
      where a.id = album_id and a.host_id = (select auth.uid())
    )
  );
create policy "Leave an album, or remove a co-host from your album"
  on public.album_members for delete to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.albums a
      where a.id = album_id and a.host_id = (select auth.uid())
    )
  );

-- Invite links: owner only.
create policy "Owners read their invite link"
  on public.album_invites for select to authenticated
  using (exists (
    select 1 from public.albums a
    where a.id = album_id and a.host_id = (select auth.uid())
  ));
create policy "Owners create their invite link"
  on public.album_invites for insert to authenticated
  with check (exists (
    select 1 from public.albums a
    where a.id = album_id and a.host_id = (select auth.uid())
  ));
create policy "Owners turn off their invite link"
  on public.album_invites for delete to authenticated
  using (exists (
    select 1 from public.albums a
    where a.id = album_id and a.host_id = (select auth.uid())
  ));
