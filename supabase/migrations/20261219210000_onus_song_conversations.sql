-- ONUS song conversations (additive only).
-- Song dislikes, comment up/down votes, emoji reactions on songs and comments,
-- one heat vote per person, and trending scores. Changes no existing table, rule or row.

-- 1. Song dislikes. A like lives in song_likes; set_song_vote() keeps the two exclusive.
create table public.song_dislikes (
  song_id uuid not null references public.songs(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (song_id, user_id)
);
create index song_dislikes_user_idx on public.song_dislikes(user_id);
alter table public.song_dislikes enable row level security;
create policy "song_dislikes read" on public.song_dislikes for select using (true);
create policy "song_dislikes insert own" on public.song_dislikes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "song_dislikes delete own" on public.song_dislikes for delete to authenticated using (user_id = (select auth.uid()));

-- set_song_vote(song, 1 | -1 | 0): like, dislike or clear, in one step.
create or replace function public.set_song_vote(p_song uuid, p_value int)
returns int language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in to vote'; end if;
  if p_value not in (-1, 0, 1) then raise exception 'Vote must be 1, 0 or -1'; end if;
  if not exists (select 1 from public.songs where id = p_song) then raise exception 'Song not found'; end if;
  if p_value = 1 then
    delete from public.song_dislikes where song_id = p_song and user_id = v_uid;
    insert into public.song_likes (song_id, user_id) values (p_song, v_uid) on conflict do nothing;
  elsif p_value = -1 then
    delete from public.song_likes where song_id = p_song and user_id = v_uid;
    insert into public.song_dislikes (song_id, user_id) values (p_song, v_uid) on conflict do nothing;
  else
    delete from public.song_likes where song_id = p_song and user_id = v_uid;
    delete from public.song_dislikes where song_id = p_song and user_id = v_uid;
  end if;
  return p_value;
end $$;
revoke all on function public.set_song_vote(uuid, int) from public, anon;
grant execute on function public.set_song_vote(uuid, int) to authenticated;

-- 2. Comment votes (up = 1, down = -1).
create table public.comment_votes (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index comment_votes_user_idx on public.comment_votes(user_id);
alter table public.comment_votes enable row level security;
create policy "comment_votes read" on public.comment_votes for select using (true);
create policy "comment_votes insert own" on public.comment_votes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "comment_votes update own" on public.comment_votes for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "comment_votes delete own" on public.comment_votes for delete to authenticated using (user_id = (select auth.uid()));

create or replace view public.comment_scores with (security_invoker = true) as
select c.id as comment_id,
  coalesce(sum(case when v.value = 1 then 1 else 0 end), 0)::int as ups,
  coalesce(sum(case when v.value = -1 then 1 else 0 end), 0)::int as downs
from public.comments c left join public.comment_votes v on v.comment_id = c.id
group by c.id;

-- 3. Reactions: a fixed emoji set, on a song or a comment. One of each emoji per person per item.
create table public.reactions (
  target_type text not null check (target_type in ('song', 'comment')),
  target_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('❤️', '😂', '😮', '😢', '🤯', '🎧', '👏', '💀')),
  created_at timestamptz not null default now(),
  primary key (target_type, target_id, user_id, emoji)
);
create index reactions_target_idx on public.reactions(target_type, target_id);
alter table public.reactions enable row level security;
create policy "reactions read" on public.reactions for select using (true);
create policy "reactions insert own" on public.reactions for insert to authenticated with check (
  user_id = (select auth.uid())
  and case target_type
    when 'song' then exists (select 1 from public.songs s where s.id = target_id)
    else exists (select 1 from public.comments c where c.id = target_id)
  end
);
create policy "reactions delete own" on public.reactions for delete to authenticated using (user_id = (select auth.uid()));

-- Reactions on a deleted song or comment go with it.
create or replace function public.reactions_cleanup() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reactions where target_type = tg_argv[0] and target_id = old.id;
  return old;
end $$;
revoke all on function public.reactions_cleanup() from public, anon, authenticated;
create trigger reactions_cleanup_song after delete on public.songs for each row execute function public.reactions_cleanup('song');
create trigger reactions_cleanup_comment after delete on public.comments for each row execute function public.reactions_cleanup('comment');

create or replace view public.reaction_counts with (security_invoker = true) as
select target_type, target_id, emoji, count(*)::int as n
from public.reactions group by target_type, target_id, emoji;

-- 4. Heat: one per person. Moving it is allowed once every 24 hours.
create table public.heat_votes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  given_at timestamptz not null default now()
);
create index heat_votes_song_idx on public.heat_votes(song_id);
alter table public.heat_votes enable row level security;
create policy "heat_votes read" on public.heat_votes for select using (true);
revoke insert, update, delete on public.heat_votes from anon, authenticated;

create or replace function public.give_heat(p_song uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.heat_votes;
begin
  if v_uid is null then raise exception 'Sign in to give heat'; end if;
  if not exists (select 1 from public.songs where id = p_song) then raise exception 'Song not found'; end if;
  select * into v_row from public.heat_votes where user_id = v_uid;
  if v_row.user_id is not null then
    if v_row.song_id = p_song then return v_row.given_at; end if;
    if v_row.given_at > now() - interval '24 hours' then
      raise exception 'You can move your heat again %', to_char(v_row.given_at + interval '24 hours', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') using errcode = 'P0001';
    end if;
    update public.heat_votes set song_id = p_song, given_at = now() where user_id = v_uid returning given_at into v_row.given_at;
    return v_row.given_at;
  end if;
  insert into public.heat_votes (user_id, song_id) values (v_uid, p_song) returning given_at into v_row.given_at;
  return v_row.given_at;
end $$;
revoke all on function public.give_heat(uuid) from public, anon;
grant execute on function public.give_heat(uuid) to authenticated;

-- 5. Per-song conversation totals.
create or replace view public.song_conversation_stats with (security_invoker = true) as
select s.id as song_id,
  (select count(*) from public.song_likes l where l.song_id = s.id)::int as like_count,
  (select count(*) from public.song_dislikes d where d.song_id = s.id)::int as dislike_count,
  (select count(*) from public.comments c where c.song_id = s.id)::int as comment_count,
  (select count(*) from public.reactions r where r.target_type = 'song' and r.target_id = s.id)::int as reaction_count,
  (select count(*) from public.heat_votes h where h.song_id = s.id)::int as heat_count
from public.songs s;

-- 6. Trending (hot_songs; the older trending_songs stays as it is). Each signal fades with a 3-day half life, so new activity outranks old.
-- Weights: like 1, dislike -1, comment 2 (one per commenter per song), reaction 0.5, heat 25.
-- Votes from accounts younger than a day count half.
create or replace function public.hot_songs(p_limit int default 20, p_days int default 14)
returns table (song_id uuid, score numeric, like_count int, dislike_count int, comment_count int, heat_count int)
language sql stable security invoker set search_path = '' as $$
  with params as (select now() as t0, greatest(1, least(coalesce(p_days, 14), 60)) as days),
  sig as (
    select l.song_id, 1.0 as w, l.created_at as at, l.user_id from public.song_likes l
    union all select d.song_id, -1.0, d.created_at, d.user_id from public.song_dislikes d
    union all select c.song_id, 2.0, min(c.created_at), c.author_id from public.comments c where c.song_id is not null group by c.song_id, c.author_id
    union all select r.target_id, 0.5, r.created_at, r.user_id from public.reactions r where r.target_type = 'song'
    union all select h.song_id, 25.0, h.given_at, h.user_id from public.heat_votes h
  ),
  scored as (
    select sig.song_id,
      sum(sig.w
        * power(0.5, extract(epoch from ((select t0 from params) - sig.at)) / 259200.0)
        * case when p.created_at > sig.at - interval '1 day' then 0.5 else 1 end) as score
    from sig
    join public.profiles p on p.id = sig.user_id
    join public.songs s on s.id = sig.song_id and s.owner_id <> sig.user_id
    where sig.at > (select t0 from params) - make_interval(days => (select days from params))
    group by sig.song_id
  )
  select sc.song_id, round(sc.score::numeric, 3),
    st.like_count, st.dislike_count, st.comment_count, st.heat_count
  from scored sc join public.song_conversation_stats st on st.song_id = sc.song_id
  where sc.score > 0
  order by sc.score desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;
grant execute on function public.hot_songs(int, int) to anon, authenticated;

-- 7. Live updates for the new tables (rows are public anyway).
alter publication supabase_realtime add table public.comment_votes, public.reactions, public.song_dislikes, public.heat_votes;
