-- Undo for 20261230210000_onus_first_visit.sql. Roll the website back first, then run this,
-- then run the game_clip_source() block of 20261222140000_onus_guess_game.sql again.
drop function if exists public.game_open_round();
drop function if exists public.game_open_guess(uuid, text, integer);
drop function if exists public.signup_source_set(text, text);
drop table if exists game_private.open_items;
