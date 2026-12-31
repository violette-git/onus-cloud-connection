-- ONUS tokens (Dec 31 2026): people earn tokens for taking part, and everyone can see a person's total.
--
-- Tokens are a thank-you score inside ONUS. They are not money, not crypto and not Suno credits, and they can't be bought,
-- sold, sent or traded. Nothing here reads or writes trending, and trending reads nothing here.
--
-- How it works: no table that people write to gets a trigger, so nothing in here can stop a comment, a song or a guess.
-- token_private.earned() reads what people did and says what it is worth. token_private.settle() writes one line per thing
-- in token_private.lines, within the limits in token_private.rules, and takes a line out when the thing is gone. It runs when
-- someone looks at a total, at most every 5 minutes, and only while the switch "tokens" is on. It starts off.
--
-- Fair play:
--  * Only things people do count. Likes and plays earn nothing, for anyone.
--  * A line that needs someone else counts only when that person is somebody else (two accounts used in the same browser are
--    one person, see trending_private.links), is not banned, and has had an account for 3 days.
--  * Every line has a limit per day, and lines from the same other person a limit per week.
--  * Take a song or comment down and its tokens go too. When someone else deletes theirs, you keep what you earned there.
--  * The list of what a person earned is theirs alone. Others see the total only.
--
-- reputation_points, profile_points and trg_request_points stay as they are for app versions already on phones. Nothing new
-- reads them.
-- Safe to run twice. Undo: supabase/tests/tokens_undo.sql

create schema if not exists token_private;
revoke all on schema token_private from public, anon, authenticated;

-- What earns what. day/week/ever are how many times it counts; same_person is how many times a week with the same other person.
create table if not exists token_private.rules (
  kind text primary key,
  sort int not null,
  part text not null check (part in ('start', 'songs', 'help', 'together', 'play', 'people')),
  title text not null,
  how text,
  amount int not null check (amount between 1 and 1000),
  most int,
  per_day int,
  per_week int,
  ever int,
  same_person int,
  -- Kept even when the thing changes later (days, a finished week of mentoring).
  keeps boolean not null default false,
  link text
);
alter table token_private.rules enable row level security;
comment on table token_private.rules is 'What earns ONUS tokens. most = the biggest amount when it varies; per_day, per_week, ever = how many times it counts; same_person = times a week with the same other person.';

insert into token_private.rules (kind, sort, part, title, how, amount, most, per_day, per_week, ever, same_person, keeps, link) values
  ('start_profile',   10, 'start',    'Add a picture and a few words about you', null, 5, null, null, null, 1, null, true, '/settings'),
  ('start_song',      11, 'start',    'Put your first song up', null, 10, null, null, null, 1, null, false, '/songs/new'),
  ('start_follow',    12, 'start',    'Follow 3 people', null, 5, null, null, null, 1, null, true, '/explore?tab=musicians'),
  ('start_playlist',  13, 'start',    'Make a playlist with 5 songs', null, 5, null, null, null, 1, null, true, '/explore'),
  ('start_comment',   14, 'start',    'Comment on someone''s song', null, 5, null, null, null, 1, null, true, '/explore'),
  ('song_add',        20, 'songs',    'Add a song', null, 3, null, 3, null, null, null, false, '/songs/new'),
  ('song_family',     21, 'songs',    'Remix or cover a song here', 'Once its artist says yes. You both earn.', 5, null, 3, null, null, 2, false, '/explore'),
  ('featured',        22, 'songs',    'Pick your song for ONUS Featured', 'Once a month.', 5, null, null, null, null, null, false, '/radio'),
  ('recipe_share',    23, 'songs',    'Share a prompt recipe', null, 3, null, 1, null, null, null, false, '/recipes/new'),
  ('recipe_used',     24, 'songs',    'Someone makes a song from your recipe', null, 5, null, 5, null, null, 2, false, '/recipes'),
  ('challenge_enter', 25, 'songs',    'Enter a challenge', null, 10, null, null, null, null, null, false, '/challenges'),
  ('challenge_place', 26, 'songs',    'Place in a challenge', '50 for first, 30 for second, 20 for third.', 20, 50, null, null, null, null, false, '/challenges'),
  ('battle_win',      27, 'songs',    'Win a song battle', null, 20, null, null, null, null, null, true, '/battles'),
  ('radio_hour',      28, 'songs',    'Fill an hour on the radio', null, 5, null, null, 1, null, null, true, '/radio-hours'),
  ('request_filled',  30, 'help',     'Make a song someone asked for', 'Plus 2 for each person who backed it.', 10, 70, null, null, null, 1, false, '/requests'),
  ('request_backed',  31, 'help',     'Back a request that gets made', null, 3, null, 2, null, null, 2, false, '/requests'),
  ('comment_heart',   32, 'help',     'An artist hearts your comment', null, 2, null, 5, null, null, 5, false, '/explore'),
  ('swap_review',     33, 'help',     'Send a review in Review swap', null, 5, null, 3, null, null, null, false, '/swap'),
  ('swap_thanks',     34, 'help',     'An artist marks your review helpful', null, 5, null, 3, null, null, 3, false, '/swap'),
  ('curator',         35, 'help',     'Pick or pass a song as a curator', 'With a note to the artist.', 2, null, 5, null, null, null, false, '/curators'),
  ('mentor',          36, 'help',     'Mentor someone for a week', null, 10, null, null, null, null, 1, true, '/mentors'),
  ('accident',        37, 'help',     'Spot a happy accident', 'Once the artist answers it.', 3, null, 3, null, null, 3, false, '/vault'),
  ('report',          38, 'help',     'Report something that breaks the rules', 'Once a moderator agrees.', 5, null, 3, null, null, null, true, null),
  ('collab_take',     40, 'together', 'Your take is accepted in a room', null, 10, null, 3, null, null, 2, false, '/rooms'),
  ('collab_room',     41, 'together', 'Finish a song with someone in your room', null, 10, null, 1, null, null, null, false, '/rooms'),
  ('relay',           42, 'together', 'Finish a prompt relay', 'With 3 or more people in it.', 5, null, 2, null, null, null, true, '/relays'),
  ('party_host',      43, 'together', 'Throw a listening party', 'Once 3 other people come.', 10, null, 1, null, null, null, true, '/parties'),
  ('party_join',      44, 'together', 'Go to a listening party', null, 2, null, 2, null, null, 3, true, '/parties'),
  ('forum',           45, 'together', 'Start a talk that 3 people answer', null, 5, null, 1, null, null, null, true, '/forum'),
  ('days',            50, 'play',     'Reach a mark in Your days', '5 at 3 days, up to 300 at 1,000.', 5, 300, null, null, null, null, true, '/'),
  ('guess',           51, 'play',     'Guess 5 songs in ONUS Guess', null, 3, null, 1, null, null, null, true, '/guess'),
  ('vote',            52, 'play',     'Vote in a battle, a Take Lineup or Two versions', null, 1, null, 5, null, null, null, false, '/lineups'),
  ('case_solve',      53, 'play',     'Get a tag right in Prompt Detective', null, 2, null, 3, null, null, null, false, '/detective'),
  ('crowd',           54, 'play',     '5 people vote or guess on yours', 'A Take Lineup, Two versions or a case.', 5, null, 1, null, null, null, true, '/play'),
  ('shoutout',        55, 'play',     'Your dedication plays on the radio', null, 2, null, 1, null, null, null, true, '/shoutouts'),
  ('invite',          60, 'people',   'Bring someone to ONUS', 'Once they join by your link and take part on 5 days.', 25, null, null, 5, null, null, true, '/invite')
on conflict (kind) do update set sort = excluded.sort, part = excluded.part, title = excluded.title, how = excluded.how, amount = excluded.amount, most = excluded.most,
  per_day = excluded.per_day, per_week = excluded.per_week, ever = excluded.ever, same_person = excluded.same_person, keeps = excluded.keeps, link = excluded.link;

create table if not exists token_private.settings (
  id boolean primary key default true check (id),
  -- Things done before this earn nothing. Set when the switch first goes on.
  since timestamptz not null default 'infinity',
  settled_at timestamptz,
  again_at timestamptz not null default '-infinity'
);
alter table token_private.settings enable row level security;
insert into token_private.settings default values on conflict do nothing;

-- One line per thing that earned. Only its owner reads it, through my_tokens().
create table if not exists token_private.lines (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null references token_private.rules(kind),
  source text not null,
  amount int not null check (amount between 1 and 1000),
  giver uuid references public.profiles(id) on delete set null,
  about uuid,
  earned_at timestamptz not null,
  made_at timestamptz not null default now(),
  gone_at timestamptz,
  -- 'gone' = the thing is not there any more, 'admin' = an owner took it back (never comes back by itself).
  gone_why text check (gone_why in ('gone', 'admin')),
  unique (user_id, kind, source)
);
create index if not exists token_lines_who on token_private.lines (user_id, earned_at desc) where gone_at is null;
create index if not exists token_lines_giver on token_private.lines (giver) where giver is not null;
alter table token_private.lines enable row level security;

-- Pairs of accounts seen in one browser. trending_private.links only looks back 30 days; this remembers.
create table if not exists token_private.same (
  a uuid not null references public.profiles(id) on delete cascade,
  b uuid not null references public.profiles(id) on delete cascade,
  primary key (a, b)
);
create index if not exists token_same_b on token_private.same (b);
alter table token_private.same enable row level security;

-- Is p_other somebody else, whose say counts for p_user?
create or replace function token_private.other(p_user uuid, p_other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_other is not null and p_user is not null and p_other <> p_user
    and not exists (select 1 from token_private.same s where s.a = p_user and s.b = p_other)
    and exists (select 1 from public.profiles p where p.id = p_other and p.created_at < now() - interval '3 days')
    and not exists (select 1 from public.user_bans b where b.user_id = p_other and b.lifted_at is null and (b.until is null or b.until > now()));
$$;

-- The days people took part, the same things as my_days().
create or replace function token_private.days() returns table (user_id uuid, day date)
language sql stable security definer set search_path = '' as $$
  select q.u, (q.at at time zone public.radio_tz())::date from (
    select i.player as u, i.guessed_at as at from game_private.items i where i.guessed_at is not null
    union all select l.user_id, l.created_at from public.song_likes l
    union all select h.user_id, h.given_at from public.heat_votes h
    union all select c.author_id, c.created_at from public.comments c
    union all select p.author_id, p.created_at from public.posts p
    union all select s.owner_id, s.created_at from public.songs s
    union all select r.reviewer_id, r.sent_at from public.swap_reviews r where r.sent_at is not null) q
  group by 1, 2;
$$;

-- Everything people did that is worth tokens, before any limit. at = when it became worth something.
create or replace function token_private.earned()
returns table (user_id uuid, kind text, source text, giver uuid, about uuid, at timestamptz, amount int)
language sql stable security definer set search_path = '' as $$
  with d as materialized (select x.user_id, x.day, row_number() over (partition by x.user_id order by x.day) as n from token_private.days() x)
  -- Getting started
  select p.id, 'start_profile', 'once', null::uuid, null::uuid, now(), null::int from public.profiles p where p.avatar_url is not null and char_length(btrim(p.bio)) >= 20
  union all select s.owner_id, 'start_song', 'once', null, null, min(s.created_at), null from public.songs s where s.hidden_at is null group by s.owner_id
  union all select f.follower_id, 'start_follow', 'once', null, null, max(f.created_at), null from public.follows f group by f.follower_id having count(*) >= 3
  union all select q.owner_id, 'start_playlist', 'once', null, null, min(q.at), null from (
      select l.owner_id, max(x.added_at) as at from public.playlists l join public.playlist_songs x on x.playlist_id = l.id group by l.id, l.owner_id having count(*) >= 5) q group by q.owner_id
  union all select c.author_id, 'start_comment', 'once', null, null, min(c.created_at), null from public.comments c join public.songs s on s.id = c.song_id
      where c.hidden_at is null and token_private.other(c.author_id, s.owner_id) group by c.author_id
  -- Songs. The same song put up again is the same line.
  union all select s.owner_id, 'song_add', coalesce(s.suno_song_id, s.source_url, s.id::text), null, null, min(s.created_at), null from public.songs s where s.hidden_at is null group by s.owner_id, 3
  union all select x.who, 'song_family', l.id::text, x.giver, x.about, coalesce(l.decided_at, l.created_at), null
      from public.song_links l join public.songs c on c.id = l.child_song_id join public.songs p on p.id = l.parent_song_id
      cross join lateral (values (c.owner_id, p.owner_id, p.id), (p.owner_id, c.owner_id, c.id)) x(who, giver, about)
      where l.status = 'confirmed' and c.hidden_at is null and p.hidden_at is null and token_private.other(x.who, x.giver)
  union all select f.user_id, 'featured', f.month::text, null, null, f.added_at, null from public.featured_adds f where f.removed_at is null and f.song_id is not null
  union all select r.author_id, 'recipe_share', r.id::text, null, null, r.created_at, null from public.recipes r where char_length(btrim(r.style_prompt)) >= 20
      and not exists (select 1 from public.recipes o where o.id <> r.id and o.created_at < r.created_at and lower(btrim(o.style_prompt)) = lower(btrim(r.style_prompt)))
  union all select r.author_id, 'recipe_used', r.id || ':' || x.added_by, x.added_by, null, min(x.created_at), null from public.recipe_songs x join public.recipes r on r.id = x.recipe_id
      where token_private.other(r.author_id, x.added_by) group by r.author_id, r.id, x.added_by
  union all select e.entrant_id, 'challenge_enter', e.challenge_id::text, null, e.challenge_id, e.created_at, null from public.challenge_entries e join public.challenges c on c.id = e.challenge_id
      where token_private.other(e.entrant_id, c.created_by)
  union all select e.entrant_id, 'challenge_place', e.challenge_id::text, null, e.challenge_id, coalesce(c.closed_at, c.ends_at), (array[50, 30, 20])[e.winner_rank]
      from public.challenge_entries e join public.challenges c on c.id = e.challenge_id where e.winner_rank between 1 and 3 and c.status = 'closed' and token_private.other(e.entrant_id, c.created_by)
  union all select s.owner_id, 'battle_win', w.id::text, null, w.id, w.at, null from (
      select b.id, b.starts_at + interval '24 hours' as at, v.song_id, count(*) as n, sum(count(*)) over (partition by b.id) as votes
      from public.radio_bookings b join public.battle_votes v on v.booking_id = b.id where b.kind = 'battle' and b.status = 'booked' and b.starts_at < now() - interval '24 hours' group by b.id, b.starts_at, v.song_id) w
      join public.songs s on s.id = w.song_id where w.votes >= 5 and w.n * 2 > w.votes -- two songs in a battle, a tie has no winner
        and (select count(*) from public.battle_votes v where v.booking_id = w.id and v.song_id = w.song_id and token_private.other(s.owner_id, v.voter_id)) >= 3
  union all select b.owner_id, 'radio_hour', b.id::text, null, null, b.starts_at + interval '1 hour', null from public.radio_bookings b
      where b.kind = 'takeover' and b.status = 'booked' and b.owner_id is not null and b.starts_at < now() - interval '1 hour'
  -- Helping out
  union all select r.creator_id, 'request_filled', r.id::text, r.requester_id, r.id, max(dl.at), 10 + 2 * least(30, (
      select count(*)::int from public.pledges g where g.request_id = r.id and token_private.other(r.creator_id, g.user_id) and g.user_id <> r.requester_id
        and not exists (select 1 from token_private.same s where s.a = r.requester_id and s.b = g.user_id)))
      from public.song_requests r join (select x.request_id, x.creator_id, min(x.created_at) as at from public.deliveries x group by 1, 2) dl on dl.request_id = r.id and dl.creator_id = r.creator_id
      where r.status in ('delivered', 'completed') and token_private.other(r.creator_id, r.requester_id) group by r.id
  union all select g.user_id, 'request_backed', r.id::text, r.creator_id, r.id, min(dl.created_at), null from public.pledges g join public.song_requests r on r.id = g.request_id
      join public.deliveries dl on dl.request_id = r.id and dl.creator_id = r.creator_id and dl.created_at > g.created_at
      where r.status in ('delivered', 'completed') and g.user_id <> r.requester_id and token_private.other(g.user_id, r.creator_id) group by g.user_id, r.id
  union all select c.author_id, 'comment_heart', c.id::text, t.owner, t.about, x.created_at, null from public.comments c
      cross join lateral (select s.owner_id as owner, s.id as about from public.songs s where s.id = c.song_id union all select p.author_id, p.id from public.posts p where p.id = c.post_id) t
      join public.reactions x on x.target_type = 'comment' and x.target_id = c.id and x.user_id = t.owner and x.emoji = '❤️'
      where c.hidden_at is null and token_private.other(c.author_id, t.owner)
  union all select r.reviewer_id, 'swap_review', r.id::text, null, r.swap_id, r.sent_at, null from public.swap_reviews r join public.swap_songs w on w.id = r.swap_id
      where r.sent_at is not null and r.hidden_at is null and token_private.other(r.reviewer_id, w.owner_id)
  union all select r.reviewer_id, 'swap_thanks', r.id::text, w.owner_id, r.swap_id, r.helpful_at, null from public.swap_reviews r join public.swap_songs w on w.id = r.swap_id
      where r.helpful_at is not null and r.hidden_at is null and token_private.other(r.reviewer_id, w.owner_id)
  union all select k.curator_id, 'curator', k.queue_id::text, null, k.queue_id, k.created_at, null from public.curator_picks k join public.curator_queue q on q.id = k.queue_id
      where char_length(btrim(k.note)) >= 15 and token_private.other(k.curator_id, q.sender_id)
  union all select m.mentor_id, 'mentor', m.asker_id::text, m.asker_id, null, m.changed_at + interval '7 days', null from (
      select distinct on (a.mentor_id, a.asker_id) a.* from public.mentor_asks a where a.state = 'on' and a.changed_at < now() - interval '7 days' order by a.mentor_id, a.asker_id, a.changed_at) m
      where token_private.other(m.mentor_id, m.asker_id)
  union all select a.marked_by, 'accident', a.id::text, s.owner_id, s.id, coalesce(a.verdict_at, a.created_at), null from public.accidents a join public.songs s on s.id = a.song_id
      where a.creator_verdict is not null and token_private.other(a.marked_by, s.owner_id)
  union all select r.reporter_id, 'report', r.target_type || ':' || r.target_id, null, null, min(r.reviewed_at), null from public.reports r
      where r.status = 'actioned' and r.reviewed_at is not null and r.reviewed_by is distinct from r.reporter_id group by 1, 3
  -- Together
  union all select t.author_id, 'collab_take', t.room_id::text || ':' || t.role, r.owner_id, r.id, min(t.decided_at), null from public.collab_takes t join public.collab_rooms r on r.id = t.room_id
      where t.status = 'accepted' and t.decided_at is not null and token_private.other(t.author_id, r.owner_id) group by t.author_id, t.room_id, t.role, r.owner_id, r.id
  union all select r.owner_id, 'collab_room', r.song_id::text, null, null, max(q.at), null from public.collab_rooms r
      join lateral (select min(t.decided_at) as at from public.collab_takes t where t.room_id = r.id and t.status = 'accepted' and token_private.other(r.owner_id, t.author_id)) q on q.at is not null
      where r.song_id is not null group by r.owner_id, r.song_id
  union all select x.user_id, 'relay', l.id::text, null, l.id, l.revealed_at, null from public.relays l join public.relay_pieces x on x.relay_id = l.id
      where l.status = 'revealed' and l.revealed_at is not null and x.user_id is not null
        and (select count(*) from public.relay_pieces y where y.relay_id = l.id and token_private.other(x.user_id, y.user_id)) >= 2
  union all select p.host_id, 'party_host', p.id::text, null, null, p.ends_at, null from public.parties p where p.ends_at < now()
      and (select count(*) from public.party_people y where y.party_id = p.id and y.seen_at >= p.starts_at and token_private.other(p.host_id, y.user_id)) >= 3
  union all select y.user_id, 'party_join', p.id::text, p.host_id, null, p.ends_at, null from public.parties p join public.party_people y on y.party_id = p.id
      where p.ends_at < now() and y.seen_at >= least(p.starts_at + interval '10 minutes', p.ends_at) and token_private.other(y.user_id, p.host_id)
  union all select t.author_id, 'forum', t.id::text, null, null, t.created_at, null from public.forum_topics t
      where (select count(distinct y.author_id) from public.forum_replies y where y.topic_id = t.id and token_private.other(t.author_id, y.author_id)) >= 3
  -- Play
  union all select d.user_id, 'days', d.n::text, null, null, (d.day::timestamp + interval '12 hours') at time zone public.radio_tz(),
      case d.n when 3 then 5 when 7 then 10 when 14 then 15 when 30 then 25 when 50 then 30 when 75 then 40 when 100 then 50 when 150 then 60 when 200 then 75
        when 300 then 100 when 365 then 150 when 500 then 150 when 730 then 200 else 300 end
      from d where d.n in (3, 7, 14, 30, 50, 75, 100, 150, 200, 300, 365, 500, 730, 1000)
  union all select i.player, 'guess', i.day::text, null, null, max(i.guessed_at), null from game_private.items i where i.guessed_at is not null group by i.player, i.day having count(*) >= 5
  union all select v.voter_id, 'vote', 'battle:' || v.booking_id, null, v.booking_id, v.created_at, null from public.battle_votes v
  union all select v.voter_id, 'vote', 'lineup:' || v.lineup_id, null, v.lineup_id, v.created_at, null from public.lineup_votes v join public.lineups l on l.id = v.lineup_id where token_private.other(v.voter_id, l.creator_id)
  union all select v.voter_id, 'vote', 'version:' || v.test_id, null, v.test_id, v.created_at, null from public.version_votes v join public.version_tests t on t.id = v.test_id where token_private.other(v.voter_id, t.owner_id)
  union all select g.guesser_id, 'case_solve', g.case_id::text, null, g.case_id, c.revealed_at, null from public.detective_scores g join public.detective_cases c on c.id = g.case_id
      where c.revealed_at is not null and g.score >= 1 and token_private.other(g.guesser_id, c.creator_id)
  union all select q.who, 'crowd', q.source, null, null, q.at, null from (
      select l.creator_id as who, 'lineup:' || l.id as source, l.created_at as at, (select count(*) from public.lineup_votes v where v.lineup_id = l.id and token_private.other(l.creator_id, v.voter_id)) as n from public.lineups l
      union all select t.owner_id, 'version:' || t.id, t.created_at, (select count(*) from public.version_votes v where v.test_id = t.id and token_private.other(t.owner_id, v.voter_id)) from public.version_tests t
      union all select c.creator_id, 'case:' || c.id, c.created_at, (select count(*) from public.detective_guesses g where g.case_id = c.id and token_private.other(c.creator_id, g.guesser_id)) from public.detective_cases c) q where q.n >= 5
  union all select s.user_id, 'shoutout', s.id::text, null, null, s.told_at, null from public.radio_shouts s where s.status = 'approved' and s.told_at is not null
  -- People
  union all select i.by_id, 'invite', i.profile_id::text, i.profile_id, null, (d.day::timestamp + interval '12 hours') at time zone public.radio_tz(), null
      from public.invited i join d on d.user_id = i.profile_id and d.n = 5 where token_private.other(i.by_id, i.profile_id);
$$;

-- Is the thing a line was about (someone's song, a challenge, a party) still there?
create or replace function token_private.there(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.songs where id = p_id) or exists (select 1 from public.posts where id = p_id) or exists (select 1 from public.challenges where id = p_id)
    or exists (select 1 from public.song_requests where id = p_id) or exists (select 1 from public.swap_songs where id = p_id) or exists (select 1 from public.curator_queue where id = p_id)
    or exists (select 1 from public.collab_rooms where id = p_id) or exists (select 1 from public.relays where id = p_id) or exists (select 1 from public.radio_bookings where id = p_id)
    or exists (select 1 from public.lineups where id = p_id) or exists (select 1 from public.version_tests where id = p_id) or exists (select 1 from public.detective_cases where id = p_id);
$$;

create or replace function token_private.settle() returns void
language plpgsql security definer set search_path = '' as $$
declare v_since timestamptz; v_from timestamptz := clock_timestamp();
begin
  select s.since into v_since from token_private.settings s;
  insert into token_private.same (a, b)
  select x.user_id, y.user_id from trending_private.links x join trending_private.links y on y.person = x.person and y.user_id <> x.user_id
  on conflict do nothing;

  create temp table if not exists token_now (user_id uuid, kind text, source text, giver uuid, about uuid, at timestamptz, amount int) on commit drop;
  delete from pg_temp.token_now where true;
  insert into pg_temp.token_now select e.* from token_private.earned() e join public.profiles p on p.id = e.user_id;

  -- What is gone. A line stays when the other person's thing or account is gone, not the earner's own, and "keeps" lines stay
  -- unless the other person turns out to be the same one.
  update token_private.lines l set gone_at = now(), gone_why = 'gone'
  from token_private.rules r
  where r.kind = l.kind and l.gone_at is null
    and not exists (select 1 from pg_temp.token_now n where n.user_id = l.user_id and n.kind = l.kind and n.source = l.source)
    and case when r.keeps then l.giver is not null and exists (select 1 from token_private.same s where s.a = l.user_id and s.b = l.giver)
      else (l.giver is not null or r.same_person is null) and (l.about is null or token_private.there(l.about)) end;

  -- What came back (unhidden, put up again).
  update token_private.lines l set gone_at = null, gone_why = null
  where l.gone_why = 'gone' and exists (select 1 from pg_temp.token_now n where n.user_id = l.user_id and n.kind = l.kind and n.source = l.source);

  -- What is new, within the limits. Earlier things come first.
  insert into token_private.lines (user_id, kind, source, amount, giver, about, earned_at)
  select q.user_id, q.kind, q.source, q.amount, q.giver, q.about, q.at from (
    select n.user_id, n.kind, n.source, coalesce(n.amount, r.amount) as amount, n.giver, n.about, n.at, r.per_day, r.per_week, r.ever, r.same_person,
      row_number() over (partition by n.user_id, n.kind, (n.at at time zone public.radio_tz())::date order by n.at, n.source) as in_day,
      row_number() over (partition by n.user_id, n.kind, date_trunc('week', n.at at time zone public.radio_tz()) order by n.at, n.source) as in_week,
      row_number() over (partition by n.user_id, n.kind order by n.at, n.source) as in_all,
      row_number() over (partition by n.user_id, n.kind, n.giver, date_trunc('week', n.at at time zone public.radio_tz()) order by n.at, n.source) as with_them
    from pg_temp.token_now n join token_private.rules r on r.kind = n.kind where n.at >= v_since and n.at <= now()) q
  where q.in_day <= coalesce(q.per_day, 1000000) and q.in_week <= coalesce(q.per_week, 1000000) and q.in_all <= coalesce(q.ever, 1000000)
    and (q.giver is null or q.with_them <= coalesce(q.same_person, 1000000))
  on conflict (user_id, kind, source) do nothing;

  update token_private.settings set settled_at = now(), again_at = now() + greatest(interval '5 minutes', 60 * (clock_timestamp() - v_from)) where true;
end $$;

-- Brings the lines up to date when it is time and nobody else is doing it. Never fails the page that asked.
create or replace function token_private.fresh() returns boolean
language plpgsql security definer set search_path = '' as $$
declare s token_private.settings;
begin
  if not coalesce((select f.enabled from public.feature_flags f where f.key = 'tokens'), false) then return false; end if;
  select * into s from token_private.settings;
  if s.since = 'infinity' then update token_private.settings set since = now() where since = 'infinity'; end if;
  if s.again_at <= now() and pg_try_advisory_xact_lock(hashtext('onus tokens')) then
    begin
      perform token_private.settle();
    exception when others then
      raise warning 'tokens: %', sqlerrm;
      update token_private.settings set again_at = now() + interval '5 minutes' where true;
    end;
  end if;
  return true;
end $$;

create or replace function token_private.total(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(l.amount), 0)::int from token_private.lines l where l.user_id = p_user and l.gone_at is null;
$$;

-- Everyone: a person's total. Null while the switch is off, for someone who isn't here, and while they are banned.
create or replace function public.tokens_of(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not token_private.fresh() or not exists (select 1 from public.profiles p where p.id = p_user)
     or exists (select 1 from public.user_bans b where b.user_id = p_user and b.lifted_at is null and (b.until is null or b.until > now())) then return null; end if;
  return jsonb_build_object('total', token_private.total(p_user),
    'filled', (select count(*) from token_private.lines l where l.user_id = p_user and l.kind = 'request_filled' and l.gone_at is null));
end $$;

-- Everyone: what filling one request earned its artist, for the request's page.
create or replace function public.tokens_for_request(p_request uuid) returns int
language plpgsql security definer set search_path = '' as $$
begin
  if not token_private.fresh() then return null; end if;
  return (select l.amount from token_private.lines l where l.kind = 'request_filled' and l.source = p_request::text and l.gone_at is null limit 1);
end $$;

-- Everyone: the list of what earns what.
create or replace function public.token_rules() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when coalesce((select f.enabled from public.feature_flags f where f.key = 'tokens'), false) then
    jsonb_agg(jsonb_build_object('kind', r.kind, 'part', r.part, 'title', r.title, 'how', r.how, 'amount', r.amount, 'most', r.most, 'per_day', r.per_day,
      'per_week', r.per_week, 'once', r.ever is not distinct from 1, 'link', r.link) order by r.sort) end from token_private.rules r;
$$;

-- The person themselves: their total and what it came from.
create or replace function public.my_tokens() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_tz text := public.radio_tz(); v_day date := (now() at time zone public.radio_tz())::date;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if not token_private.fresh() then return null; end if;
  return jsonb_build_object(
    'total', token_private.total(v_uid),
    'today', (select coalesce(sum(l.amount), 0)::int from token_private.lines l where l.user_id = v_uid and l.gone_at is null and (l.earned_at at time zone v_tz)::date = v_day),
    'done', (select coalesce(jsonb_object_agg(q.kind, jsonb_build_object('n', q.n, 'today', q.today)), '{}'::jsonb) from (
      select l.kind, count(*) as n, count(*) filter (where (l.earned_at at time zone v_tz)::date = v_day) as today from token_private.lines l where l.user_id = v_uid and l.gone_at is null group by l.kind) q),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'title', q.title, 'amount', q.amount, 'at', q.earned_at) order by q.earned_at desc, q.id desc), '[]'::jsonb) from (
      select l.id, r.title, l.amount, l.earned_at from token_private.lines l join token_private.rules r on r.kind = l.kind where l.user_id = v_uid and l.gone_at is null order by l.earned_at desc, l.id desc limit 40) q));
end $$;

-- Owners and moderators: one person's lines, and taking one back.
create or replace function public.admin_tokens(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_need('users');
  return jsonb_build_object('on', token_private.fresh(), 'total', token_private.total(p_user), 'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'title', q.title, 'amount', q.amount,
      'at', q.earned_at, 'from', (select p.handle::text from public.profiles p where p.id = q.giver), 'gone_at', q.gone_at, 'gone_why', q.gone_why) order by q.earned_at desc, q.id desc), '[]'::jsonb)
    from (select l.*, r.title from token_private.lines l join token_private.rules r on r.kind = l.kind where l.user_id = p_user order by l.earned_at desc, l.id desc limit 100) q));
end $$;

create or replace function public.admin_token_take(p_line bigint, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v token_private.lines;
begin
  perform public.admin_need('users');
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Say why, in a few words'; end if;
  update token_private.lines set gone_at = now(), gone_why = 'admin' where id = p_line and gone_why is distinct from 'admin' returning * into v;
  if v.id is null then raise exception 'That line was already taken back'; end if;
  perform public.admin_log('tokens.take', 'user', v.user_id::text, jsonb_build_object('kind', v.kind, 'amount', v.amount, 'reason', left(btrim(p_reason), 300)));
end $$;

insert into public.feature_flags (key, enabled, label, description)
values ('tokens', false, 'ONUS tokens', 'On, people earn ONUS tokens for taking part and everyone sees each person''s total. Off, nothing shows and nothing is added.')
on conflict (key) do nothing;

revoke all on all tables in schema token_private from public, anon, authenticated;
revoke all on all functions in schema token_private from public, anon, authenticated;
revoke all on function public.tokens_of(uuid), public.tokens_for_request(uuid), public.token_rules(), public.my_tokens(), public.admin_tokens(uuid), public.admin_token_take(bigint, text) from public, anon, authenticated;
grant execute on function public.tokens_of(uuid), public.tokens_for_request(uuid), public.token_rules() to anon, authenticated;
grant execute on function public.my_tokens(), public.admin_tokens(uuid), public.admin_token_take(bigint, text) to authenticated;
