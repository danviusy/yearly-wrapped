-- When each photo was taken: read from the photo file in the guest's browser,
-- or typed in by the guest. Optional.
--
-- Stored without a time zone on purpose. A camera records the clock time where
-- the photo was taken ("31 Dec, 23:58") and that is what should be shown back,
-- wherever the host happens to be.
-- Run once in Supabase Dashboard -> SQL Editor, after 0002.

alter table public.photos
  add column taken_at timestamp;
