-- song_file_allowance() needs no extra rights: the uploader can already read their own radio_tracks rows
-- (RLS: active rows, or their own). Security invoker clears an advisor warning. The other song_file_*
-- functions stay security definer on purpose: radio_tracks has no write policies, and the upload secret
-- is private.
alter function public.song_file_allowance() security invoker;
