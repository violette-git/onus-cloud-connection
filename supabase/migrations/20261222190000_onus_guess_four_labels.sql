-- ONUS Guess: four answers that match the site's four AI labels by name: AI, AI+Human, Human+AI, Human.
-- ONUS never defines the labels; each answer is just the artist's own label.
-- Answer classes: ai = ai_generated; ai_human = ai_core; human_ai = ai_production; human = no_ai.
-- Points go by how far apart two labels sit in the site's own list (AI, AI+Human, Human+AI, Human):
--   exact 50 / 75 / 100 for confidence 1 / 2 / 3; next to it 20 / 10 / 0; further off 0 / -25 / -50.
-- Safe to run with no games played yet (none had been when this was written); old three-way rows, if any, are cleared.

delete from game_private.items where guess = 'mixed' or truth = 'mixed';

alter table game_private.items drop constraint if exists items_guess_check;
alter table game_private.items drop constraint if exists items_truth_check;
alter table game_private.items add constraint items_guess_check check (guess in ('ai', 'ai_human', 'human_ai', 'human'));
alter table game_private.items add constraint items_truth_check check (truth in ('ai', 'ai_human', 'human_ai', 'human'));

create or replace function game_private.class_of(p_level text) returns text
language sql immutable set search_path = '' as $$
  select case p_level when 'ai_generated' then 'ai' when 'ai_core' then 'ai_human' when 'ai_production' then 'human_ai'
    when 'no_ai' then 'human' else null end;
$$;

-- Place in the site's list of labels (0 to 3).
create or replace function game_private.rank_of(p_class text) returns integer
language sql immutable set search_path = '' as $$
  select case p_class when 'ai' then 0 when 'ai_human' then 1 when 'human_ai' then 2 when 'human' then 3 else null end;
$$;

create or replace function game_private.points(p_guess text, p_truth text, p_conf smallint) returns integer
language sql immutable set search_path = '' as $$
  select case
    when p_guess = p_truth then (array[50, 75, 100])[p_conf]
    when abs(game_private.rank_of(p_guess) - game_private.rank_of(p_truth)) = 1 then (array[20, 10, 0])[p_conf]
    else (array[0, -25, -50])[p_conf] end;
$$;

create or replace function public.game_guess(p_item uuid, p_guess text, p_confidence integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row game_private.items; v_truth text; v_level text; v_n bigint; v_fooled bigint;
begin
  if v_uid is null then raise exception 'Sign in to play'; end if;
  if p_guess is null or p_guess not in ('ai', 'ai_human', 'human_ai', 'human') then raise exception 'Pick AI, AI+Human, Human+AI or Human'; end if;
  if p_confidence is null or p_confidence not between 1 and 3 then raise exception 'Pick how sure you are'; end if;
  select * into v_row from game_private.items where id = p_item for update;
  if not found or v_row.player <> v_uid then raise exception 'That clip was not found'; end if;
  if v_row.guessed_at is null then
    select ai_level into v_level from public.songs where id = v_row.song_id;
    v_truth := game_private.class_of(v_level);
    if v_truth is null then raise exception 'This song lost its AI label. Skip to the next clip.'; end if;
    update game_private.items set guess = p_guess, confidence = p_confidence::smallint, truth = v_truth,
      points = game_private.points(p_guess, v_truth, p_confidence::smallint), guessed_at = now()
    where id = p_item returning * into v_row;
  end if;
  select count(*), count(*) filter (where guess <> truth) into v_n, v_fooled
  from game_private.items where song_id = v_row.song_id and guessed_at is not null;
  return game_private.item_json(v_row) || jsonb_build_object('song_guesses', v_n, 'song_fooled', v_fooled);
end $$;

create or replace function public.game_song_stats(p_song uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('guesses', count(*), 'fooled', count(*) filter (where guess <> truth),
    'said_ai', count(*) filter (where guess = 'ai'), 'said_ai_human', count(*) filter (where guess = 'ai_human'),
    'said_human_ai', count(*) filter (where guess = 'human_ai'), 'said_human', count(*) filter (where guess = 'human'))
  from game_private.items i
  where i.song_id = p_song and i.guessed_at is not null
    and exists (select 1 from public.songs s where s.id = p_song and s.hidden_at is null);
$$;

create or replace function public.admin_game_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.radio_is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'pool', (select count(*) from game_private.pool()),
    'labelled_with_file_missing_label', (select count(distinct s.id) from public.songs s join public.radio_tracks t on t.song_id = s.id
        where s.ai_level is null and s.hidden_at is null and t.status = 'active' and public.radio_track_cleared(t)),
    'players_7d', (select count(distinct player) from game_private.items where guessed_at > now() - interval '7 days'),
    'guesses_7d', (select count(*) from game_private.items where guessed_at > now() - interval '7 days'),
    'flags', coalesce((select jsonb_agg(x order by (x->>'doubt')::numeric desc) from (
        select jsonb_build_object('song_id', s.id, 'title', s.title, 'handle', pr.handle, 'ai_level', s.ai_level,
          'guesses', count(*), 'confident_wrong', count(*) filter (where i.confidence = 3 and i.guess <> i.truth),
          'said_ai', count(*) filter (where i.guess = 'ai'), 'said_ai_human', count(*) filter (where i.guess = 'ai_human'),
          'said_human_ai', count(*) filter (where i.guess = 'human_ai'), 'said_human', count(*) filter (where i.guess = 'human'),
          'doubt', round((count(*) filter (where i.confidence >= 2 and i.guess <> i.truth))::numeric / count(*), 2)) x
        from game_private.items i join public.songs s on s.id = i.song_id join public.profiles pr on pr.id = s.owner_id
        where i.guessed_at is not null
        group by s.id, s.title, pr.handle, s.ai_level
        having count(*) >= 8 and (count(*) filter (where i.confidence >= 2 and i.guess <> i.truth))::numeric / count(*) >= 0.6) y), '[]'::jsonb));
end $$;

-- The Made by People show's line names the label only, with no description of it.
update public.radio_blocks set tagline = 'Songs labeled Human by their artists. Sundays at noon.'
where id = 'people' and tagline = 'Songs made by people, with no AI. Sundays at noon.';

revoke all on function game_private.rank_of(text) from public, anon, authenticated;
