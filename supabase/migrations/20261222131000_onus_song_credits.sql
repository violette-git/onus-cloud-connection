-- The artist's own credits line, in their words ("my lyrics and vocals, Suno instrumental, mastered by me").
-- Optional, plain text, one line, up to 200 characters. The owner writes it like any other song field.
alter table public.songs add column if not exists credits text;
alter table public.songs drop constraint if exists songs_credits_check;
alter table public.songs add constraint songs_credits_check
  check (credits is null or (char_length(credits) between 1 and 200 and credits !~ '[[:cntrl:]]'));
