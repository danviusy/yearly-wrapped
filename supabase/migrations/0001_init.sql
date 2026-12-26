-- Yearly Wrapped: initial schema
-- Run once in Supabase Dashboard -> SQL Editor.
--
-- Access model
--   Hosts  : signed in with Google, role "authenticated". Row-level security
--            limits them to their own albums and what was submitted to them.
--   Guests : not signed in. They never query the database directly. The
--            Next.js server validates the share token and writes on their
--            behalf with the secret key (role "service_role", bypasses RLS).

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.albums (
  id              uuid primary key default gen_random_uuid(),
  host_id         uuid not null default auth.uid()
                    references auth.users (id) on delete cascade,
  name            text not null
                    check (char_length(btrim(name)) between 1 and 80),
  -- Guests must attach at least 1 photo and at most this many.
  max_photos      integer not null default 3
                    check (max_photos between 1 and 10),
  -- Unguessable value used in the share link: /a/<share_token>
  share_token     text not null unique
                    default replace(gen_random_uuid()::text, '-', ''),
  -- Google Drive subfolder for this album, created on first sync.
  drive_folder_id text,
  -- Hosts can close an album to stop new submissions.
  is_open         boolean not null default true,
  created_at      timestamptz not null default now()
);

create table public.submissions (
  id         uuid primary key default gen_random_uuid(),
  album_id   uuid not null references public.albums (id) on delete cascade,
  guest_name text not null
               check (char_length(btrim(guest_name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.photos (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  -- Repeated from the submission so security policies stay a single lookup.
  album_id      uuid not null references public.albums (id) on delete cascade,
  -- Path inside the "photos" bucket: <album_id>/<submission_id>/<file>
  storage_path  text not null unique,
  drive_file_id text,
  -- pending: waiting to be copied to Drive
  -- synced : copied to Drive
  -- failed : copy failed, can be retried (see drive_error)
  -- skipped: host had no Drive folder set up when it was submitted
  drive_status  text not null default 'pending'
                  check (drive_status in ('pending', 'synced', 'failed', 'skipped')),
  drive_error   text,
  created_at    timestamptz not null default now()
);

-- One row per host who has connected Google Drive. Holds a long-lived Google
-- credential, so it is server-only: RLS is on with no policies (see below).
create table public.drive_connections (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  refresh_token    text not null,
  google_email     text,
  -- Destination folder the host picked, e.g. "Wrapped".
  root_folder_id   text,
  root_folder_name text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index albums_host_id_idx        on public.albums (host_id);
create index submissions_album_id_idx  on public.submissions (album_id);
create index photos_submission_id_idx  on public.photos (submission_id);
create index photos_album_id_idx       on public.photos (album_id);
create index photos_unsynced_idx       on public.photos (album_id)
  where drive_status in ('pending', 'failed');

-- ---------------------------------------------------------------------------
-- Photo limit, enforced in the database as a backstop to the server check
-- ---------------------------------------------------------------------------

create function public.enforce_photo_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allowed  integer;
  existing integer;
begin
  select a.max_photos into allowed
  from public.albums a
  where a.id = new.album_id;

  select count(*) into existing
  from public.photos p
  where p.submission_id = new.submission_id;

  if existing >= allowed then
    raise exception 'This album accepts at most % photos per person', allowed
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger photos_enforce_limit
  before insert on public.photos
  for each row execute function public.enforce_photo_limit();

-- ---------------------------------------------------------------------------
-- Table privileges
-- ---------------------------------------------------------------------------

revoke all on public.albums, public.submissions, public.photos, public.drive_connections
  from anon, authenticated;

grant select, insert, update, delete on public.albums      to authenticated;
grant select, delete                 on public.submissions to authenticated;
grant select, delete                 on public.photos      to authenticated;

grant all on public.albums, public.submissions, public.photos, public.drive_connections
  to service_role;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.albums            enable row level security;
alter table public.submissions       enable row level security;
alter table public.photos            enable row level security;
alter table public.drive_connections enable row level security;
-- drive_connections: no policies on purpose. Only the server can read it.

-- Albums: a host has full control of their own.
create policy "Hosts read their albums"
  on public.albums for select to authenticated
  using (host_id = (select auth.uid()));

create policy "Hosts create their albums"
  on public.albums for insert to authenticated
  with check (host_id = (select auth.uid()));

create policy "Hosts update their albums"
  on public.albums for update to authenticated
  using (host_id = (select auth.uid()))
  with check (host_id = (select auth.uid()));

create policy "Hosts delete their albums"
  on public.albums for delete to authenticated
  using (host_id = (select auth.uid()));

-- Submissions and photos: a host can view and remove what was sent to their
-- albums. Only the server creates them.
create policy "Hosts read submissions to their albums"
  on public.submissions for select to authenticated
  using (exists (
    select 1 from public.albums a
    where a.id = album_id and a.host_id = (select auth.uid())
  ));

create policy "Hosts delete submissions to their albums"
  on public.submissions for delete to authenticated
  using (exists (
    select 1 from public.albums a
    where a.id = album_id and a.host_id = (select auth.uid())
  ));

create policy "Hosts read photos in their albums"
  on public.photos for select to authenticated
  using (exists (
    select 1 from public.albums a
    where a.id = album_id and a.host_id = (select auth.uid())
  ));

create policy "Hosts delete photos in their albums"
  on public.photos for delete to authenticated
  using (exists (
    select 1 from public.albums a
    where a.id = album_id and a.host_id = (select auth.uid())
  ));

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------

-- Private bucket. Guests upload through one-time signed upload URLs issued by
-- the server; hosts view photos through signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'photos',
  'photos',
  false,
  15728640, -- 15 MB per file
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

-- The first folder of every object path is the album id, which ties each file
-- back to its host.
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

-- Note: deleting an album or submission removes its rows here but not the
-- files in the bucket. The app deletes the files first, then the rows.
