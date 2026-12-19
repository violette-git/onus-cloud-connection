-- ONUS song files: WAV files too (the "WAV Audio" download on Suno), next to mp3 and m4a.
--
-- A WAV is uncompressed and large, so it is only kept together with the smaller car copy (about
-- 128 kbps MP3) that the uploader's browser makes; phones, cars and the web radio play that copy.
-- Size limits: mp3 and m4a up to 20 MB (as before), wav up to 64 MB. Car copies stay up to 20 MB.
--
-- No data changes and nothing is dropped but three CHECK constraints, each replaced in the same
-- transaction by a wider one that every existing row already meets:
--   radio_tracks_content_type_check  audio/mpeg, audio/mp4            -> also audio/wav
--   radio_tracks_r2_key_check        radio/<32 hex>.(mp3|m4a)         -> also .wav
--   radio_tracks_byte_size_check     1 to 20 MB                       -> 1 to 64 MB
-- New checks (also met by every existing row):
--   radio_tracks_size_by_type        mp3 and m4a stay within 20 MB
--   radio_tracks_wav_needs_car       a wav always has its car copy
--   radio_tracks_key_matches_type    the key's extension matches the content type

alter table public.radio_tracks
  add constraint radio_tracks_content_type_v2 check (content_type = any (array['audio/mpeg'::text, 'audio/mp4'::text, 'audio/wav'::text])),
  add constraint radio_tracks_r2_key_v2 check (r2_key ~ '^radio/[0-9a-f]{32}\.(mp3|m4a|wav)$'),
  add constraint radio_tracks_byte_size_v2 check (byte_size between 1 and 67108864),
  add constraint radio_tracks_size_by_type check (content_type = 'audio/wav' or byte_size <= 20971520),
  add constraint radio_tracks_wav_needs_car check (content_type <> 'audio/wav' or car_r2_key is not null),
  add constraint radio_tracks_key_matches_type check (
    (content_type = 'audio/mpeg' and r2_key like '%.mp3')
    or (content_type = 'audio/mp4' and r2_key like '%.m4a')
    or (content_type = 'audio/wav' and r2_key like '%.wav'));

alter table public.radio_tracks drop constraint if exists radio_tracks_content_type_check;
alter table public.radio_tracks drop constraint if exists radio_tracks_r2_key_check;
alter table public.radio_tracks drop constraint if exists radio_tracks_byte_size_check;

comment on column public.radio_tracks.content_type is 'The original file''s type: audio/mpeg (mp3), audio/mp4 (m4a) or audio/wav (wav, always with a car copy).';
