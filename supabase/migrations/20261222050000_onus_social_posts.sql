-- ONUS launch post scheduler (Dec 22 2026): the /admin/posts page in the owner console.
--
-- 1. social_posts: one row per planned social post (site, text or thread parts, media note, time, status).
--    Owners only (admin_can('radio'), the same cap as /admin/radio and /admin/discord). Read and edit
--    straight from the page through RLS; id, site and claimed_at cannot be changed from the browser.
-- 2. Bluesky auto-posting. The Pages worker (src/social/routes.ts) posts as the owner's Bluesky account:
--    - "Post now": social_post_claim(id) then social_post_done(...), asked as the signed-in owner.
--    - The 5 minute timer (discord-tick cron -> POST /api/social/tick): social_tick_claim(secret) then
--      social_post_done(..., secret). The worker has no service key, so the timer proves itself with
--      SOCIAL_TICK_SECRET, checked here against its SHA-256 in social_settings. The owner's own page
--      writes that hash (social_tick_key_sync, through GET /api/social/status) the first time he opens
--      /admin/posts after the secret is set. The secret itself is never stored.
--    claimed_at stops two runs posting the same row. The timer never takes a claimed row again (so a run
--    that posted but could not mark the row cannot post it twice); "Post now" can retake a claim older
--    than 10 minutes, and the page shows such a row as stuck so he checks Bluesky first.
-- 3. Seed: the 24 launch posts from onus-launch/posts.json ("when" was America/Chicago local time).
--
-- Additive only: two new tables, new functions, one trigger. Nothing else changes. Safe to run twice
-- (the seed uses on conflict do nothing, so edits made on the page are kept).
--
-- Rollback:
--   drop table if exists public.social_posts cascade; drop table if exists public.social_settings cascade;
--   drop function if exists public.social_post_claim(text), public.social_tick_claim(text, integer),
--     public.social_post_done(text, boolean, text, text, text), public.social_tick_key_sync(text),
--     public.social_tick_ok(text), public.social_posts_guard();

-- ============================================================================================
-- 1. Posts
-- ============================================================================================
create table if not exists public.social_posts (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  site text not null check (site in ('x','bluesky','instagram','threads','facebook','tiktok','youtube','reddit',
                                     'discord','suno','hackernews','producthunt')),
  kind text not null default 'post' check (char_length(kind) between 1 and 40),
  title text not null default '' check (char_length(title) <= 300),
  body text not null default '' check (char_length(body) <= 10000),
  parts jsonb check (parts is null or jsonb_typeof(parts) = 'array'),
  media text check (media is null or char_length(media) <= 300),
  note text not null default '' check (char_length(note) <= 2000),
  scheduled_at timestamptz not null,
  auto boolean not null default false,
  status text not null default 'planned' check (status in ('planned','posted','skipped','failed')),
  posted_at timestamptz,
  post_url text check (post_url is null or (char_length(post_url) <= 500 and post_url ~ '^https://')),
  last_error text check (last_error is null or char_length(last_error) <= 1000),
  claimed_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists social_posts_due_idx on public.social_posts (scheduled_at) where status = 'planned' and auto;
comment on table public.social_posts is 'ONUS launch posts for /admin/posts. Owners only. Only Bluesky posts can auto-post (src/social/routes.ts).';

alter table public.social_posts enable row level security;
revoke all on public.social_posts from anon, authenticated;
grant select on public.social_posts to authenticated;
grant update (title, body, parts, media, note, scheduled_at, auto, status, posted_at, post_url, last_error)
  on public.social_posts to authenticated;

drop policy if exists "social posts owner read" on public.social_posts;
create policy "social posts owner read" on public.social_posts for select to authenticated
  using ((select public.admin_can('radio')));
drop policy if exists "social posts owner edit" on public.social_posts;
create policy "social posts owner edit" on public.social_posts for update to authenticated
  using ((select public.admin_can('radio'))) with check ((select public.admin_can('radio')));

-- Keeps updated_at fresh, refuses auto on anything but Bluesky, and writes the audit log for page edits.
create or replace function public.social_posts_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if new.auto and new.site <> 'bluesky' then
    raise exception 'Only Bluesky posts can post by themselves' using errcode = '22023';
  end if;
  if (select auth.uid()) is not null then
    if new.status is distinct from old.status then
      perform public.admin_log('social.' || new.status, 'social_post', new.id,
        jsonb_build_object('from', old.status, 'to', new.status, 'url', new.post_url));
    elsif new.body is distinct from old.body or new.parts is distinct from old.parts or new.title is distinct from old.title
       or new.scheduled_at is distinct from old.scheduled_at or new.auto is distinct from old.auto then
      perform public.admin_log('social.edit', 'social_post', new.id,
        jsonb_build_object('scheduled_at', new.scheduled_at, 'auto', new.auto));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists social_posts_guard on public.social_posts;
create trigger social_posts_guard before update on public.social_posts
  for each row execute function public.social_posts_guard();

-- ============================================================================================
-- 2. Auto-posting (Bluesky only)
-- ============================================================================================
create table if not exists public.social_settings (
  id boolean primary key default true check (id),
  tick_key_hash text check (tick_key_hash is null or tick_key_hash ~ '^[0-9a-f]{64}$'),
  tick_key_set_at timestamptz,
  last_tick_at timestamptz
);
alter table public.social_settings enable row level security;
revoke all on public.social_settings from anon, authenticated;
insert into public.social_settings (id) values (true) on conflict (id) do nothing;

-- Internal: is this the timer's secret?
create or replace function public.social_tick_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(char_length(p_secret) between 24 and 512
    and (select s.tick_key_hash from public.social_settings s where s.id) = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex'), false);
$$;

-- Owner: store the SHA-256 (hex) of SOCIAL_TICK_SECRET, sent by the worker. Returns the state.
create or replace function public.social_tick_key_sync(p_hash text) returns json
language plpgsql security definer set search_path = '' as $$
declare v public.social_settings;
begin
  perform public.admin_need('radio');
  if p_hash is not null and p_hash !~ '^[0-9a-f]{64}$' then raise exception 'Not a SHA-256 hash' using errcode = '22023'; end if;
  insert into public.social_settings (id) values (true) on conflict (id) do nothing;
  select * into v from public.social_settings where id;
  if p_hash is not null and v.tick_key_hash is distinct from p_hash then
    update public.social_settings set tick_key_hash = p_hash, tick_key_set_at = now() where id returning * into v;
    perform public.admin_log('social.tick_linked', 'social', 'tick', '{}'::jsonb);
  end if;
  return json_build_object('linked', v.tick_key_hash is not null and v.tick_key_hash = p_hash,
                           'linked_at', v.tick_key_set_at, 'last_tick_at', v.last_tick_at);
end $$;

-- Owner, "Post now": claim one Bluesky post (planned or failed) and return it.
create or replace function public.social_post_claim(p_id text) returns json
language plpgsql security definer set search_path = '' as $$
declare v public.social_posts;
begin
  perform public.admin_need('radio');
  update public.social_posts set claimed_at = now()
  where id = p_id and site = 'bluesky' and status in ('planned','failed')
    and (claimed_at is null or claimed_at < now() - interval '10 minutes')
  returning * into v;
  if not found then
    raise exception 'That post is not a Bluesky post waiting to go out, or it is going out right now' using errcode = '55000';
  end if;
  return row_to_json(v);
end $$;

-- The timer: claim up to p_limit due Bluesky posts that have Auto on.
create or replace function public.social_tick_claim(p_secret text, p_limit int default 3) returns json
language plpgsql security definer set search_path = '' as $$
declare v json; v_last timestamptz;
begin
  if not public.social_tick_ok(p_secret) then
    raise exception 'Wrong or unlinked tick secret' using errcode = '42501';
  end if;
  select last_tick_at into v_last from public.social_settings where id for update;
  if v_last is not null and v_last > now() - interval '50 seconds' then return '[]'::json; end if;
  update public.social_settings set last_tick_at = now() where id;
  with due as (
    select p.id from public.social_posts p
    where p.status = 'planned' and p.auto and p.site = 'bluesky' and p.scheduled_at <= now()
      and p.claimed_at is null
    order by p.scheduled_at
    limit greatest(1, least(coalesce(p_limit, 3), 10))
    for update skip locked
  ), claimed as (
    update public.social_posts p set claimed_at = now() from due where p.id = due.id returning p.*
  )
  select coalesce(json_agg(row_to_json(c) order by c.scheduled_at), '[]'::json) into v from claimed c;
  return v;
end $$;

-- After posting: mark a claimed post posted (with its URL) or failed (with the error).
-- p_secret null means the signed-in owner (Post now); otherwise the timer.
create or replace function public.social_post_done(p_id text, p_ok boolean, p_url text default null, p_error text default null, p_secret text default null)
returns json
language plpgsql security definer set search_path = '' as $$
declare v public.social_posts;
begin
  if p_secret is null then
    perform public.admin_need('radio');
  elsif not public.social_tick_ok(p_secret) then
    raise exception 'Wrong or unlinked tick secret' using errcode = '42501';
  end if;
  if p_ok and (p_url is null or p_url !~ '^https://bsky\.app/profile/[^/]+/post/[A-Za-z0-9]+$') then
    raise exception 'A posted post needs its bsky.app address' using errcode = '22023';
  end if;
  update public.social_posts set
    status = case when p_ok then 'posted' else 'failed' end,
    posted_at = case when p_ok then now() else posted_at end,
    post_url = case when p_ok then p_url else post_url end,
    last_error = case when p_ok then left(p_error, 1000) else left(coalesce(p_error, 'Bluesky did not take the post'), 1000) end,
    claimed_at = null
  where id = p_id and claimed_at is not null and status in ('planned','failed')
  returning * into v;
  if not found then raise exception 'That post was not being posted' using errcode = '55000'; end if;
  if p_secret is not null then
    perform public.admin_log(case when p_ok then 'social.posted' else 'social.failed' end, 'social_post', p_id,
      jsonb_build_object('by', 'timer', 'url', p_url, 'error', left(p_error, 200)));
  end if;
  return row_to_json(v);
end $$;

revoke all on function public.social_posts_guard() from public, anon, authenticated;
revoke all on function public.social_tick_ok(text) from public, anon, authenticated;
revoke all on function public.social_tick_key_sync(text) from public, anon;
revoke all on function public.social_post_claim(text) from public, anon;
revoke all on function public.social_tick_claim(text, integer) from public;
revoke all on function public.social_post_done(text, boolean, text, text, text) from public;
grant execute on function public.social_tick_key_sync(text) to authenticated;
grant execute on function public.social_post_claim(text) to authenticated;
-- The timer calls these with the publishable key (anon) and proves itself with the secret.
grant execute on function public.social_tick_claim(text, integer) to anon, authenticated;
grant execute on function public.social_post_done(text, boolean, text, text, text) to anon, authenticated;

-- ============================================================================================
-- 3. Seed: the launch posts (times are Central, America/Chicago)
-- ============================================================================================
insert into public.social_posts (id, site, kind, title, body, parts, media, note, scheduled_at) values
  ('suno-bio', 'suno', 'bio', 'Your Suno bio and new song descriptions', 'Hear me 24/7 on ONUS Radio: onus.social', null, null, 'Add to your Suno bio and to the description of new songs.', timestamp '2026-12-23 12:00' at time zone 'America/Chicago'),
  ('x-thread', 'x', 'thread', 'Launch thread (5 posts)', '', '["I make music with AI. There was nowhere for those songs to just play, so I built a radio station. ONUS Radio is live 24/7 and anyone can send their song in.", "How it works: add your song, upload the file, and it joins the station. Everyone hears the same second at the same time, like real radio.", "It isn''t only radio. Profiles, collabs (find a singer, a lyricist, cover art), feedback, chat, and a Discord that talks to the site.", "It works with Suno, Treblo, Google Flow Music, Eleven Music and more. Free. No money changes hands, ever.", "I''d love your songs on it this week. onus.social"]'::jsonb, 'post-launch-1080x1350.png', 'Attach the launch image to the first post.', timestamp '2026-12-27 10:00' at time zone 'America/Chicago'),
  ('bsky-launch', 'bluesky', 'post', 'Launch post', 'ONUS Radio is live: a free 24/7 station for AI musicians, played from a tape deck app on my PC. Songs come from the people who made them, and they can take them off any time. If you make music with AI tools, come hang out. onus.social', null, null, 'Don''t post into art hashtags.', timestamp '2026-12-27 11:00' at time zone 'America/Chicago'),
  ('ig-reel-car', 'instagram', 'reel', 'Reel: the car', 'The drive home hits different when it''s your song on the radio. ONUS Radio plays AI music 24/7, sent in by the people who made it. Send yours: link in bio. #aimusic #sunoai #aimusiccommunity #onusradio', null, 'car clip (you film it)', 'Shot: dashboard, ONUS on Android Auto, your song playing, you turn it up. Turn on AI info.', timestamp '2026-12-27 12:00' at time zone 'America/Chicago'),
  ('threads-launch', 'threads', 'post', 'Launch post', 'I built a radio station for AI music, because my songs had nowhere to just play. It''s live now, 24/7, and anyone can send theirs in. What are you making with? onus.social', null, null, '', timestamp '2026-12-27 12:15' at time zone 'America/Chicago'),
  ('fb-page-launch', 'facebook', 'post', 'Page post', 'ONUS Radio is live 24/7. It''s a free station and community for AI musicians, and every song on air was sent in by the person who made it. Send yours at onus.social', null, 'post-launch-1080x1350.png', '', timestamp '2026-12-27 13:00' at time zone 'America/Chicago'),
  ('tiktok-car', 'tiktok', 'video', 'Clip 1: the car', 'I made this song with AI and now it plays on a real 24/7 station. Anyone can send theirs in. onus.social #aimusic #sunoai #aimusiccommunity #onusradio', null, 'car clip (you film it)', 'On screen: POV: your AI song comes on the radio on the drive home. Turn on the AI-generated content label.', timestamp '2026-12-27 18:00' at time zone 'America/Chicago'),
  ('ig-story', 'instagram', 'story', 'Story', 'Add a link sticker to onus.social and a poll: Would you put your song on the radio? Yes / Already did', null, 'story-launch-1080x1920.png', '', timestamp '2026-12-27 19:00' at time zone 'America/Chicago'),
  ('ig-feed', 'instagram', 'post', 'Feed post', 'ONUS Radio is live. A free 24/7 station and community for AI musicians on any tool. Send your song and it goes on air for everyone listening. Find collabs, get feedback, hang out. Link in bio.', null, 'post-launch-1080x1350.png', '', timestamp '2026-12-28 12:00' at time zone 'America/Chicago'),
  ('tiktok-build', 'tiktok', 'video', 'Clip 2: build in public', 'Day 1 of ONUS Radio. Send me your song. #aimusic #buildinpublic #sunoai', null, 'screen clip (you film it)', 'On screen: I built a 24/7 radio station for AI musicians. Shot: Tape Deck on your PC, cut to the radio page, cut to the car. Voice: I make songs with AI, and there was nowhere for them to just play. So I built a station. It runs off a tape deck app on my PC and plays songs people send in. It''s free. onus.social', timestamp '2026-12-28 18:00' at time zone 'America/Chicago'),
  ('reddit-mods', 'reddit', 'message', 'Message to r/SunoAI mods', 'Hi, I built ONUS, a free 24/7 radio station and community for AI musicians. No money, no ads, songs are sent in by the people who made them. Would you be okay with one post introducing it, or is there a thread you''d prefer? Happy to follow whatever works for the sub.', null, null, 'Read the sidebar first. Comment and help for a few days before posting links.', timestamp '2026-12-29 09:00' at time zone 'America/Chicago'),
  ('fb-groups', 'facebook', 'group', 'Group post (AI music groups that allow it)', 'Hey all, I built a free 24/7 radio station for AI music and I''m looking for the first 50 artists to play. Any tool works (Suno, Treblo, Eleven Music, Flow Music). No cost, you keep your songs and can take them off any time. Happy to play yours this week: onus.social. Admins, delete if this isn''t okay here.', null, null, 'Read each group''s rules first.', timestamp '2026-12-29 12:00' at time zone 'America/Chicago'),
  ('discord-promo', 'discord', 'post', 'Self-promo channels', 'ONUS Radio is a free 24/7 station for AI music. Send your song and it plays on air for everyone listening. Any tool. onus.social', null, null, 'Only in servers with a self-promo channel. Not in Suno''s server unless its rules say so.', timestamp '2026-12-29 15:00' at time zone 'America/Chicago'),
  ('yt-short', 'youtube', 'short', 'Short: My AI song on a 24/7 radio station (I built it)', 'ONUS Radio plays AI music 24/7, sent in by the people who made it. Free for any tool. Send yours: onus.social', null, 'car clip (you film it)', 'Mark altered or synthetic content at upload.', timestamp '2026-12-29 17:00' at time zone 'America/Chicago'),
  ('reddit-sideproject', 'reddit', 'post', 'I built a 24/7 radio station for AI musicians', 'I make songs with AI and there was nowhere for them to just play, so I built ONUS: a station where everyone hears the same song at the same time and the songs come from the artists. It runs from a Windows playout app on my PC through Cloudflare, with a website and an Android app (it works in the car). Would love feedback on what''s confusing. onus.social', null, null, 'r/SideProject', timestamp '2026-12-30 09:00' at time zone 'America/Chicago'),
  ('reddit-megathread', 'reddit', 'comment', 'Megathread comment (r/AI_Music, r/aiMusic)', 'I run ONUS Radio, a free 24/7 station for AI music. Looking for the first 50 artists to play this week, any tool. onus.social', null, null, 'Only in the self-promo megathread.', timestamp '2026-12-30 10:00' at time zone 'America/Chicago'),
  ('x-single', 'x', 'post', 'Single post', 'Built a 24/7 radio station for AI musicians. Your song, on air, tonight. Free. onus.social', null, null, '', timestamp '2026-12-30 12:00' at time zone 'America/Chicago'),
  ('tiktok-ask', 'tiktok', 'video', 'Clip 3: the ask', 'First 50 artists get on air this week. Link in bio or onus.social #aimusic #sunoai #udio #elevenmusic', null, 'selfie clip (you film it)', 'On screen: Send me your AI song. I''ll play it on the radio tonight. Shot: you, then the radio page.', timestamp '2026-12-30 18:00' at time zone 'America/Chicago'),
  ('challenge-x', 'x', 'post', 'First weekly challenge', 'First ONUS weekly challenge is up. Make a song on this week''s theme with any AI tool, send it in, and the best 3 get radio play all week. onus.social/challenges', null, null, 'Add the theme once you pick it.', timestamp '2027-01-02 12:00' at time zone 'America/Chicago'),
  ('challenge-bsky', 'bluesky', 'post', 'First weekly challenge', 'First ONUS weekly challenge is up. Make a song on this week''s theme with any AI tool, send it in, and the best 3 get radio play all week. onus.social/challenges', null, null, 'Add the theme once you pick it.', timestamp '2027-01-02 12:05' at time zone 'America/Chicago'),
  ('challenge-threads', 'threads', 'post', 'First weekly challenge', 'First ONUS weekly challenge is up. Make a song on this week''s theme with any AI tool, send it in, and the best 3 get radio play all week. onus.social/challenges', null, null, 'Add the theme once you pick it.', timestamp '2027-01-02 12:10' at time zone 'America/Chicago'),
  ('challenge-ig', 'instagram', 'story', 'Challenge story', 'Weekly challenge is live. Best 3 songs get radio play all week. Link sticker: onus.social/challenges', null, 'story-launch-1080x1920.png', 'Add the theme once you pick it.', timestamp '2027-01-02 12:30' at time zone 'America/Chicago'),
  ('show-hn', 'hackernews', 'post', 'Show HN: ONUS, a 24/7 radio station for AI-made music', 'https://onus.social/radio', null, null, 'Never ask friends to upvote. Be around to answer comments for a few hours.', timestamp '2027-01-13 08:00' at time zone 'America/Chicago'),
  ('product-hunt', 'producthunt', 'launch', 'ONUS Radio: a 24/7 radio station and community for AI musicians', 'Tagline: Your AI song, on the radio tonight. Free, any tool.', null, 'post-launch-1080x1350.png', 'Product Hunt days start at 12:01 AM Pacific. Never ask friends to upvote.', timestamp '2027-01-20 02:01' at time zone 'America/Chicago')
on conflict (id) do nothing;
