-- Each ONUS Radio host says their own lines.
--
--   radio_host_scripts          what Dez, Hush, Pepper and Pops can say, one row per line. {title}, {handle}, {prev_title},
--                               {prev_handle}, {station}, {block} and {host} are filled in. from_hour and to_hour: only
--                               between those hours at the station. A sentence names either a song or a station, never both,
--                               because every sentence is one recording (src/radio/hostLines.ts).
--   radio_host_settings.scripts off until every line is recorded. Off again: the hosts go back to radio_host_lines at once.
--   radio_plays.script_id       which line was said, so a channel uses the ones it has not heard for longest.
--
-- radio_extend_channel() is not changed: it still picks the moment and the kind of break, and the trigger
-- radio_plays_a_script() puts the host's own words in. Countdowns, battles, takeovers and dedications keep their lines.
-- Taken back out by supabase/tests/host_scripts_undo.sql.

create table if not exists public.radio_host_scripts (
  id text primary key,
  host_id text not null references public.radio_hosts(id) on delete cascade,
  kind text not null check (kind in ('intro','intro_solo','outro','outro_same','station_id','late','sign_on','block_open','first_upload','tag')),
  line text not null check (char_length(line) between 8 and 240),
  from_hour int check (from_hour between 0 and 23),
  to_hour int check (to_hour between 1 and 24),
  check ((from_hour is null) = (to_hour is null) and (from_hour is null or from_hour < to_hour))
);
comment on table public.radio_host_scripts is 'What each radio host can say, in their own words. Picked by radio_host_script() when radio_host_settings.scripts is on.';
create index if not exists radio_host_scripts_host on public.radio_host_scripts (host_id, kind);
alter table public.radio_host_scripts enable row level security;
drop policy if exists "radio_host_scripts read" on public.radio_host_scripts;
create policy "radio_host_scripts read" on public.radio_host_scripts for select using (true);
revoke insert, update, delete, truncate on public.radio_host_scripts from anon, authenticated;
grant select on public.radio_host_scripts to anon, authenticated;

alter table public.radio_host_settings add column if not exists scripts boolean not null default false;
alter table public.radio_plays add column if not exists script_id text;
create index if not exists radio_plays_script on public.radio_plays (channel_id, script_id, starts_at) where script_id is not null;

-- The line for a break, filled in except {host}: one of the third this channel has gone without for longest.
create or replace function public.radio_host_script(p_host text, p_kind text, p_channel text, p_track uuid, p_at timestamptz, p_block text,
  out script text, out said text)
returns record language plpgsql volatile security definer set search_path to '' as $$
declare v_title text; v_handle text; v_prev_title text; v_prev_handle text; v_kind text := p_kind; v_remarks text[]; v_remark text; v_song uuid;
        v_hour int := extract(hour from (p_at at time zone public.radio_tz())); v_station text; v_block text;
begin
  if not coalesce((select s.scripts from public.radio_host_settings s where s.id = 1), false) then return; end if;
  select s.id, s.title, pr.handle into v_song, v_title, v_handle
  from public.radio_tracks t join public.songs s on s.id = t.song_id left join public.profiles pr on pr.id = t.uploader_id where t.id = p_track;
  select s.title, pr.handle into v_prev_title, v_prev_handle
  from public.radio_plays p join public.radio_tracks t on t.id = p.track_id join public.songs s on s.id = t.song_id
  left join public.profiles pr on pr.id = t.uploader_id
  where p.kind = 'song' and p.channel_id = p_channel and p.ends_at <= p_at order by p.starts_at desc limit 1;

  -- A few of the breaks that would look back at the last song introduce the next one instead.
  if v_kind = 'outro' and (v_prev_title is null or random() < 0.35) then v_kind := 'intro'; end if;
  if v_kind = 'outro' and v_prev_handle = v_handle then v_kind := 'outro_same'; end if;
  if v_kind not in ('station_id', 'late', 'sign_on') then
    -- The song's next remark in turn goes last, unless this channel heard it in the last 3 hours: the names come
    -- early in a break, because the song fades in under the last words.
    v_remarks := public.radio_remarks_for(v_song, 'line');
    if cardinality(v_remarks) > 0 and (v_kind <> 'intro' or random() < 0.65) then
      v_remark := v_remarks[1 + ((select count(*) from public.radio_plays p where p.track_id = p_track and p.kind = 'host') % cardinality(v_remarks))::int];
      if exists (select 1 from public.radio_plays p where p.channel_id = p_channel and p.kind = 'host'
                 and p.starts_at > p_at - interval '3 hours' and position(v_remark in p.host_generated) > 0) then v_remark := null; end if;
    end if;
    if v_remark is null and v_kind = 'intro' then v_kind := 'intro_solo'; end if;
  end if;

  select q.id, q.line into script, said from (
    select x.id, x.line, row_number() over (order by x.last_at nulls first, random()) as rn, count(*) over () as n from (
      select l.id, l.line, (select max(p.starts_at) from public.radio_plays p where p.channel_id = p_channel and p.script_id = l.id) as last_at
      from public.radio_host_scripts l
      where l.host_id = p_host and l.kind = v_kind and (l.from_hour is null or (v_hour >= l.from_hour and v_hour < l.to_hour))) x) q
  where q.rn <= ceil(q.n / 3.0) order by random() limit 1;
  if script is null then return; end if; -- no line of this kind for this host: the shared one stays

  select c.name into v_station from public.radio_channels c where c.id = p_channel;
  select b.name into v_block from public.radio_blocks b where b.id = p_block;
  said := public.radio_render(replace(replace(said, '{station}', coalesce(v_station, 'ONUS Radio')), '{block}', coalesce(v_block, v_station, 'ONUS Radio')), v_title, v_handle, v_prev_title, v_prev_handle);
  if v_remark is not null then said := said || ' ' || v_remark; end if;
end $$;
revoke execute on function public.radio_host_script(text, text, text, uuid, timestamptz, text) from public, anon, authenticated;

-- Runs just before radio_plays_host() (triggers go in name order), which fills in {host} and sets the length.
create or replace function public.radio_plays_a_script()
returns trigger language plpgsql security definer set search_path to '' as $$
declare v_kind text; v_host text; v_own record;
begin
  if new.kind <> 'host' or new.host_generated is not null or new.booking_id is not null or new.shout_id is not null then return new; end if;
  select l.kind into v_kind from public.radio_host_lines l where l.id = new.host_line_id;
  if v_kind is null or v_kind not in ('intro', 'outro', 'station_id', 'late', 'sign_on', 'block_open', 'first_upload') then return new; end if;
  select (public.radio_host_pick(new.channel_id, s.genres)).host into v_host
  from public.radio_tracks t join public.songs s on s.id = t.song_id where t.id = new.track_id;
  select * into v_own from public.radio_host_script(v_host, v_kind, new.channel_id, new.track_id, new.starts_at, new.block_id);
  if v_own.script is not null then
    new.script_id := v_own.script;
    new.host_generated := left(v_own.said, 400);
  end if;
  return new;
exception when others then
  raise warning 'radio_plays_a_script: %', sqlerrm; -- the shared line is said instead
  return new;
end $$;
revoke execute on function public.radio_plays_a_script() from public, anon, authenticated;
drop trigger if exists radio_plays_a_script on public.radio_plays;
create trigger radio_plays_a_script before insert on public.radio_plays for each row execute function public.radio_plays_a_script();

-- Pops, the second host: a song's own words first, and four of his others, a different four every hour.
create or replace function public.radio_remarks(p_song uuid default null)
returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('song_id', x.id, 'line', to_jsonb(x.l), 'tag', to_jsonb(x.t))), '[]'::jsonb)
  from (select s.id, public.radio_remarks_for(s.id, 'line') l, public.radio_remarks_for(s.id, 'tag') ||
               case when p_song is not null and (select g.scripts from public.radio_host_settings g where g.id = 1) then
                 array(select r.line from public.radio_host_scripts r where r.kind = 'tag'
                       order by md5(r.id || p_song::text || date_trunc('hour', now())::text) limit 4) else '{}'::text[] end t
        from (select distinct t.song_id from public.radio_tracks t where t.status = 'active' and t.on_radio and (p_song is null or t.song_id = p_song)) a
        join public.songs s on s.id = a.song_id where s.hidden_at is null) x
  where cardinality(x.l) + cardinality(x.t) > 0;
$$;

insert into public.radio_host_scripts (id, host_id, kind, line, from_hour, to_hour) values
  ('dez_intro_01', 'main', 'intro', 'Here''s {title}, from {handle}.', null, null),
  ('dez_intro_02', 'main', 'intro', 'Next up is {title}, by {handle}.', null, null),
  ('dez_intro_03', 'main', 'intro', 'This next one is {title}, by {handle}.', null, null),
  ('dez_intro_04', 'main', 'intro', '{handle} made this next one, and it''s called {title}.', null, null),
  ('dez_intro_05', 'main', 'intro', 'I''ve got {title} for you, from {handle}.', null, null),
  ('dez_intro_06', 'main', 'intro', 'Coming up now, it''s {title} by {handle}.', null, null),
  ('dez_intro_07', 'main', 'intro', 'All right, this is {title} from {handle}.', null, null),
  ('dez_intro_08', 'main', 'intro', 'You''ll want to write this one down, it''s {title} by {handle}.', null, null),
  ('dez_intro_09', 'main', 'intro', 'It''s my turn to pick, so here''s {title} from {handle}.', null, null),
  ('dez_intro_10', 'main', 'intro', 'I like the name of this one, it''s {title} by {handle}.', null, null),
  ('dez_intro_11', 'main', 'intro', 'Don''t go anywhere yet, because this is {title} from {handle}.', null, null),
  ('dez_intro_12', 'main', 'intro', 'I''ve been waiting to play you {title}, by {handle}.', null, null),
  ('dez_intro_13', 'main', 'intro', 'Before you ask me what this is, it''s {title} by {handle}.', null, null),
  ('dez_intro_14', 'main', 'intro', 'If you only remember one name today, make it {handle}. This next one is {title}, by {handle}.', null, null),
  ('dez_intro_15', 'main', 'intro', 'I had a whole speech ready, but you''d rather hear {title} by {handle}.', null, null),
  ('dez_intro_solo_01', 'main', 'intro_solo', 'Here''s {title}, from {handle}. I''ll bet you a dollar you play it again later.', null, null),
  ('dez_intro_solo_02', 'main', 'intro_solo', 'Next up is {title}, by {handle}. Hear the whole thing before you decide, that''s all I''m asking.', null, null),
  ('dez_intro_solo_03', 'main', 'intro_solo', 'This next one is {title}, by {handle}. If you''re listening on phone speakers I''m not mad, but I am asking you to reconsider.', null, null),
  ('dez_intro_solo_04', 'main', 'intro_solo', 'I''ve got {title} for you, from {handle}. Car speaker, kitchen speaker, one working earbud, I''ll take whatever you''ve got.', null, null),
  ('dez_intro_solo_05', 'main', 'intro_solo', 'All right, this is {title} from {handle}. You can''t skip on the radio, so you and I are going to hear all of it.', null, null),
  ('dez_intro_solo_06', 'main', 'intro_solo', 'Here''s {title}, from {handle}. You''re allowed to pretend you already knew this one.', null, null),
  ('dez_intro_solo_07', 'main', 'intro_solo', 'Coming up now, it''s {title} by {handle}. Rate it out of ten, and then add a point because I said so.', null, null),
  ('dez_intro_solo_08', 'main', 'intro_solo', 'Next up is {title}, by {handle}. If a friend pops into your head while it''s on, send it to them.', null, null),
  ('dez_intro_solo_09', 'main', 'intro_solo', 'This next one is {title}, by {handle}. Three people you know would love it, and I can''t tell you which three.', null, null),
  ('dez_intro_solo_10', 'main', 'intro_solo', '{handle} made this next one, and it''s called {title}. Whatever you were about to say, hold that thought for one song.', null, null),
  ('dez_intro_solo_11', 'main', 'intro_solo', 'Here''s {title}, from {handle}. There''s a heart button right there, and I''m not begging, I''m just pointing at it.', null, null),
  ('dez_intro_solo_12', 'main', 'intro_solo', 'I''ve got {title} for you, from {handle}. Finish what you''re doing, or don''t, and tell everybody it was my fault.', null, null),
  ('dez_intro_solo_13', 'main', 'intro_solo', 'Coming up now, it''s {title} by {handle}. This goes out to whoever got stuck with the dishes tonight.', null, null),
  ('dez_intro_solo_14', 'main', 'intro_solo', 'Here''s {title}, from {handle}. If you''re sitting in traffic right now, you have my sympathy and one good song.', null, null),
  ('dez_intro_solo_15', 'main', 'intro_solo', 'This next one is {title}, by {handle}. Remember the name, because somebody in your house is about to ask you.', null, null),
  ('dez_intro_solo_16', 'main', 'intro_solo', 'Next up is {title}, by {handle}. Turn to the person next to you, point at the speaker, and don''t explain yourself.', null, null),
  ('dez_intro_solo_17', 'main', 'intro_solo', 'All right, this is {title} from {handle}. I won''t tell you what it''s about, because I want to see if you catch it.', null, null),
  ('dez_intro_solo_18', 'main', 'intro_solo', 'Here''s {title}, from {handle}. Every song has one person out there who plays it to death, and it might be you this time.', null, null),
  ('dez_intro_solo_19', 'main', 'intro_solo', '{handle} made this next one, and it''s called {title}. You''ve got a few minutes, so spend them here with me.', null, null),
  ('dez_intro_solo_20', 'main', 'intro_solo', 'Next up is {title}, by {handle}. Tell me your first thought when it starts, there''s a comment box for exactly that.', null, null),
  ('dez_intro_solo_21', 'main', 'intro_solo', 'I''ve got {title} for you, from {handle}. I can''t see you dancing, and that''s a promise, so go right ahead.', null, null),
  ('dez_intro_solo_22', 'main', 'intro_solo', 'This next one is {title}, by {handle}. Give it one minute, and if it isn''t for you I''ll get you with the next one.', null, null),
  ('dez_intro_solo_23', 'main', 'intro_solo', 'Coming up now, it''s {title} by {handle}. You talked me into one more, so this is on you.', null, null),
  ('dez_intro_solo_24', 'main', 'intro_solo', 'Here''s {title}, from {handle}. I''d play this at my own party and then stand by the speaker to watch people''s faces.', null, null),
  ('dez_intro_solo_25', 'main', 'intro_solo', 'All right, this is {title} from {handle}. Nobody''s grading you, so hum along as badly as you want.', null, null),
  ('dez_intro_solo_26', 'main', 'intro_solo', '{handle} made this next one, and it''s called {title}. Somebody played it back one last time and decided it was ready for you.', null, null),
  ('dez_intro_solo_27', 'main', 'intro_solo', 'Next up is {title}, by {handle}. Check your volume, and then go one higher than is polite.', null, null),
  ('dez_intro_solo_28', 'main', 'intro_solo', 'I''ve got {title} for you, from {handle}. I was going to say something clever here, but the song starts sooner if I don''t.', null, null),
  ('dez_intro_solo_29', 'main', 'intro_solo', 'This next one is {title}, by {handle}. You could look at the screen, or you could let it surprise you.', null, null),
  ('dez_intro_solo_30', 'main', 'intro_solo', 'Here''s {title}, from {handle}. I have exactly one job around here, and you''re listening to it.', null, null),
  ('dez_outro_01', 'main', 'outro', 'That was {prev_title}, by {prev_handle}. Next up is {title}, by {handle}.', null, null),
  ('dez_outro_02', 'main', 'outro', 'That was {prev_title}, and I''m keeping it on my list. Here''s {title}, from {handle}.', null, null),
  ('dez_outro_03', 'main', 'outro', '{prev_handle} made that last one, and I thought you should know. This next one is {title}, by {handle}.', null, null),
  ('dez_outro_04', 'main', 'outro', 'That was {prev_title}, by {prev_handle}. If you liked it, go tell them, because it only takes four seconds. Here''s {title}, from {handle}.', null, null),
  ('dez_outro_05', 'main', 'outro', 'I''d have played {prev_title} twice, but there''s a line. Next up is {title}, by {handle}.', null, null),
  ('dez_outro_06', 'main', 'outro', 'In case you missed the name, that was {prev_title} by {prev_handle}. Here''s {title}, from {handle}.', null, null),
  ('dez_outro_07', 'main', 'outro', 'You just heard {prev_title}, so go argue about it in the comments. I''ve got {title} for you, from {handle}.', null, null),
  ('dez_outro_08', 'main', 'outro', '{prev_handle} made that last one, and that''s a hard act to follow. Let''s see what happens with {title}, by {handle}.', null, null),
  ('dez_outro_09', 'main', 'outro', 'That was {prev_title}, and now somebody else gets a turn. Here''s {title}, from {handle}.', null, null),
  ('dez_outro_same_01', 'main', 'outro_same', 'That was {prev_title}, and I''m staying with the same artist because I want to. Here''s {title}, from {handle}.', null, null),
  ('dez_outro_same_02', 'main', 'outro_same', 'You just heard {prev_title}, and there''s more where that came from. This next one is {title}, by {handle}.', null, null),
  ('dez_outro_same_03', 'main', 'outro_same', 'That was {prev_title}, and I''m not ready to change the subject. Next up is {title}, by {handle}.', null, null),
  ('dez_outro_same_04', 'main', 'outro_same', 'I was going to switch artists after {prev_title}, and then I changed my mind. Here''s {title}, from {handle}.', null, null),
  ('dez_outro_same_05', 'main', 'outro_same', 'If you liked {prev_title}, I''ve got good news for you. {handle} made this next one, and it''s called {title}.', null, null),
  ('dez_outro_same_06', 'main', 'outro_same', 'Don''t clap yet, because {handle} has another one for you. This next one is {title}, by {handle}.', null, null),
  ('dez_outro_same_07', 'main', 'outro_same', 'That was {prev_title}, so keep that one in your pocket. I''ve got {title} for you, from {handle}.', null, null),
  ('dez_outro_same_08', 'main', 'outro_same', 'You''d think {handle} would need a rest by now. Coming up now, it''s {title} by {handle}.', null, null),
  ('dez_outro_same_09', 'main', 'outro_same', 'You just heard {prev_title}, and we''re going to stay right here a bit longer. Next up is {title}, by {handle}.', null, null),
  ('dez_station_id_01', 'main', 'station_id', 'Everybody on {station} hears this at the same second, so you''ve got company even if your kitchen''s empty.', null, null),
  ('dez_station_id_02', 'main', 'station_id', 'I''m {host}, this is {station}, and that''s really all you need to know about me.', null, null),
  ('dez_station_id_03', 'main', 'station_id', 'This is {host} with a reminder that you can''t skip on the radio, so you and me are in this together.', null, null),
  ('dez_station_id_04', 'main', 'station_id', 'People keep asking how long I''ve been on today, and the answer is all of it, I''ve been on for all of it.', null, null),
  ('dez_station_id_05', 'main', 'station_id', 'If you just got here, you didn''t miss a thing, and if you''ve been here a while, thank you for that.', null, null),
  ('dez_station_id_06', 'main', 'station_id', 'I''d tell you to relax, but nobody in history has relaxed because somebody told them to.', null, null),
  ('dez_station_id_07', 'main', 'station_id', 'Somewhere right now, a person is explaining a song to a friend who only wanted to borrow the charger.', null, null),
  ('dez_station_id_08', 'main', 'station_id', 'You probably don''t know a single phone number by heart, but you know every word of some song from sixth grade.', null, null),
  ('dez_station_id_09', 'main', 'station_id', 'You know that song you skip every time, right up until the day you don''t, well, I live for that day.', null, null),
  ('dez_station_id_10', 'main', 'station_id', 'Nobody has ever been sad about walking in during the good part of a song.', null, null),
  ('dez_station_id_11', 'main', 'station_id', 'Old songs count on {station}, because if you never heard it, it''s new to you.', null, null),
  ('dez_station_id_12', 'main', 'station_id', 'Songs don''t expire, and some of these waited a long time for you to show up.', null, null),
  ('dez_station_id_13', 'main', 'station_id', 'If you ever finished a song in the car after you''d already parked, that''s the whole review right there.', null, null),
  ('dez_station_id_14', 'main', 'station_id', 'Everybody tells me they have no time for new music, and then they spend ten seconds listening to me.', null, null),
  ('dez_station_id_15', 'main', 'station_id', 'If you made a song, send it in, and I''ll say your name on the air and do my best to say it right.', null, null),
  ('dez_station_id_16', 'main', 'station_id', 'Do me a favor and tell one person about {station} today, just one, because I''m not greedy.', null, null),
  ('dez_station_id_17', 'main', 'station_id', 'You can leave a comment on the exact second you liked, and somebody out there is checking for those.', null, null),
  ('dez_station_id_18', 'main', 'station_id', 'If you''re pretending to work right now, I promise you''re not the only one on {station}.', null, null),
  ('dez_station_id_19', 'main', 'station_id', 'I judge a song by whether I''d turn it down to answer the phone, and most calls don''t make it.', null, null),
  ('dez_station_id_20', 'main', 'station_id', 'There are people who check the title first and people who like to be surprised, and I''ve got room for both.', null, null),
  ('dez_station_id_21', 'main', 'station_id', 'If all you''re doing today is laundry and this, that''s a perfectly good plan.', null, null),
  ('dez_station_id_22', 'main', 'station_id', 'I never understood guilty pleasures, because if you like it you should play it with the windows down.', null, null),
  ('dez_station_id_23', 'main', 'station_id', 'If your neighbor can hear this, they''re welcome, and I mean that both ways.', null, null),
  ('dez_station_id_24', 'main', 'station_id', 'Sing along even if you don''t know the words, and if anybody complains, tell them it''s a remix.', null, null),
  ('dez_station_id_25', 'main', 'station_id', 'Your favorite song this year might be one you hear by accident, so stick around and have an accident.', null, null),
  ('dez_station_id_26', 'main', 'station_id', 'I''m {host}, and you can ask me for pretty much anything except silence.', null, null),
  ('dez_station_id_27', 'main', 'station_id', 'Check on the friend who only ever sends you songs, because that''s how they say hello.', null, null),
  ('dez_station_id_28', 'main', 'station_id', 'I always say I don''t have a favorite, and that''s a lie, and I''m not telling you which one it is.', null, null),
  ('dez_station_id_29', 'main', 'station_id', 'Good morning, and I don''t trust anyone who''s cheerful this early, so I''ll keep it short.', 5, 10),
  ('dez_station_id_30', 'main', 'station_id', 'If you''re brushing your teeth right now, give it the full two minutes and I''ll wait right here.', 5, 10),
  ('dez_station_id_31', 'main', 'station_id', 'Good morning from {host}, and my advice is to find your keys first and worry about your attitude later.', 6, 11),
  ('dez_station_id_32', 'main', 'station_id', 'It''s around lunchtime here at the station, so go eat something that isn''t over the sink.', 11, 14),
  ('dez_station_id_33', 'main', 'station_id', 'This is the part of the afternoon where the clock stops moving, so let me help you with that.', 14, 17),
  ('dez_station_id_34', 'main', 'station_id', 'Drink some water, answer that one email you''ve been avoiding, and then come right back to me.', 14, 17),
  ('dez_station_id_35', 'main', 'station_id', 'If you''re on your way home, take the long way once and see what happens.', 16, 19),
  ('dez_station_id_36', 'main', 'station_id', 'Dinner''s a good time for new music, because somebody complains and then they ask you who it is.', 17, 20),
  ('dez_station_id_37', 'main', 'station_id', 'It''s evening here at the station, so go ahead and cancel one thing tomorrow, I won''t tell anybody.', 19, 24),
  ('dez_station_id_38', 'main', 'station_id', 'The day''s mostly over, and whatever you got done was plenty, so sit down for a minute.', 19, 24),
  ('dez_late_01', 'main', 'late', 'It''s past midnight here at the station, so it''s you and me and whoever''s raiding the fridge.', 0, 3),
  ('dez_late_02', 'main', 'late', 'If you can''t sleep, stop checking the time, because I can tell you right now that it''s late.', null, null),
  ('dez_late_03', 'main', 'late', 'Nothing good gets decided at this hour, so don''t text them, just stay here with me.', null, null),
  ('dez_late_04', 'main', 'late', 'If you''re up with a baby right now, you''re doing fine, and you''re doing it in the dark.', null, null),
  ('dez_late_05', 'main', 'late', 'If you''re on the night shift, this one''s for you, because you keep things running while the rest of us drool on a pillow.', null, null),
  ('dez_late_06', 'main', 'late', 'It''s after three in the morning here, and I''m not even going to ask what you''re doing up.', 3, 4),
  ('dez_late_07', 'main', 'late', 'This is the hour when the late people and the early people share the road, so wave to each other.', 4, 6),
  ('dez_late_08', 'main', 'late', 'My rule for a late night kitchen is that if you eat it standing up, it doesn''t count.', null, null),
  ('dez_late_09', 'main', 'late', 'I like this hour, because nobody''s calling and nobody needs a ride anywhere.', null, null),
  ('dez_late_10', 'main', 'late', 'Somebody''s making a song right now with the door shut so they don''t wake up the house, and I hope they keep going.', null, null),
  ('dez_late_11', 'main', 'late', 'You can go to bed or you can hear one more song, and I already know which one you''re picking.', null, null),
  ('dez_late_12', 'main', 'late', 'Half the good ideas in the world showed up at this hour, and so did most of the bad ones.', null, null),
  ('dez_late_13', 'main', 'late', 'I''m pretty sure you said one more song about six songs ago.', null, null),
  ('dez_block_open_01', 'main', 'block_open', 'It''s a brand new hour, and that means it''s time for {block}. Here''s {title}, from {handle}.', null, null),
  ('dez_block_open_02', 'main', 'block_open', 'I''m {host}, this is {block}, and I brought plenty of songs. Next up is {title}, by {handle}.', null, null),
  ('dez_block_open_03', 'main', 'block_open', 'Somebody flip the sign on the door, because it''s {block} now. This next one is {title}, by {handle}.', null, null),
  ('dez_block_open_04', 'main', 'block_open', 'You made it just in time for the start of {block}. I''ve got {title} for you, from {handle}.', null, null),
  ('dez_block_open_05', 'main', 'block_open', 'This is {block} on {station}, so I''ll do the talking and you do the listening. Here''s {title}, from {handle}.', null, null),
  ('dez_block_open_06', 'main', 'block_open', 'The clock says it''s time for {block}, and I do what the clock says. Coming up now, it''s {title} by {handle}.', null, null),
  ('dez_block_open_07', 'main', 'block_open', 'Welcome to {block}, and if you only stay for one song, stay for this. Next up is {title}, by {handle}.', null, null),
  ('dez_sign_on_01', 'main', 'sign_on', 'We''re back on the air, I''m {host}, this is {station}, and I owe you a song.', null, null),
  ('dez_sign_on_02', 'main', 'sign_on', 'You''re listening to {station} again, and I''m choosing to believe that you missed me.', null, null),
  ('dez_sign_on_03', 'main', 'sign_on', 'Sorry about the quiet back there, this is {host} on {station} with a stack of songs and no excuses.', null, null),
  ('dez_sign_on_04', 'main', 'sign_on', 'This is {host}, back on {station}, and I''d like us both to act like nothing happened.', null, null),
  ('dez_first_upload_01', 'main', 'first_upload', 'It''s the first time on the air for {handle}, so be nice, and be loud about it. Here''s {title}, from {handle}.', null, null),
  ('dez_first_upload_02', 'main', 'first_upload', 'We''ve got a new name on {station}, and I like new names. This next one is {title}, by {handle}.', null, null),
  ('dez_first_upload_03', 'main', 'first_upload', 'Somebody hit send on their very first song and probably held their breath, and I''m happy to say it worked. Next up is {title}, by {handle}.', null, null),
  ('dez_first_upload_04', 'main', 'first_upload', 'Everybody say hello to {handle}, because this is their first song on the station. I''ve got {title} for you, from {handle}.', null, null),
  ('hush_intro_01', 'chill', 'intro', '{title}, by {handle}.', null, null),
  ('hush_intro_02', 'chill', 'intro', 'This is {title}, by {handle}.', null, null),
  ('hush_intro_03', 'chill', 'intro', 'Here''s {title}. From {handle}.', null, null),
  ('hush_intro_04', 'chill', 'intro', '{handle} made this. It''s called {title}.', null, null),
  ('hush_intro_05', 'chill', 'intro', 'Come closer. This is {title}, by {handle}.', null, null),
  ('hush_intro_06', 'chill', 'intro', 'No rush. Here''s {title}. From {handle}.', null, null),
  ('hush_intro_07', 'chill', 'intro', 'When you''re ready. {title}, by {handle}.', null, null),
  ('hush_intro_08', 'chill', 'intro', 'Easy now. {title}, by {handle}.', null, null),
  ('hush_intro_09', 'chill', 'intro', 'Listen to this with me. {handle} made this. It''s called {title}.', null, null),
  ('hush_intro_10', 'chill', 'intro', 'Let your shoulders drop. This is {title}, by {handle}.', null, null),
  ('hush_intro_11', 'chill', 'intro', 'Leave the light how it is. {title}, by {handle}.', null, null),
  ('hush_intro_12', 'chill', 'intro', 'Just this, for a while. Here''s {title}. From {handle}.', null, null),
  ('hush_intro_13', 'chill', 'intro', 'Close your eyes, unless you''re driving. This is {title}, by {handle}.', null, null),
  ('hush_intro_14', 'chill', 'intro', 'I saved you a seat. {title}, by {handle}.', null, null),
  ('hush_intro_solo_01', 'chill', 'intro_solo', '{title}, by {handle}. Put down whatever''s in your hands. Just for this one.', null, null),
  ('hush_intro_solo_02', 'chill', 'intro_solo', 'This is {title}, by {handle}. Find the softest chair in the room. I''ll wait.', null, null),
  ('hush_intro_solo_03', 'chill', 'intro_solo', '{title}, by {handle}. You don''t have to like it right away. Some songs take the stairs.', null, null),
  ('hush_intro_solo_04', 'chill', 'intro_solo', 'Here''s {title}. From {handle}. If you''ve been holding your jaw tight all day, you can let go of it now.', null, null),
  ('hush_intro_solo_05', 'chill', 'intro_solo', '{title}, by {handle}. Nothing is due during this song.', null, null),
  ('hush_intro_solo_06', 'chill', 'intro_solo', '{handle} made this. It''s called {title}. I''m going to be quiet now.', null, null),
  ('hush_intro_solo_07', 'chill', 'intro_solo', 'This is {title}, by {handle}. Let the first few seconds go by without deciding anything.', null, null),
  ('hush_intro_solo_08', 'chill', 'intro_solo', '{title}, by {handle}. Somebody you used to know would love this. You don''t have to tell them.', null, null),
  ('hush_intro_solo_09', 'chill', 'intro_solo', 'This is {title}, by {handle}. Turn it down a little. You might hear more that way.', null, null),
  ('hush_intro_solo_10', 'chill', 'intro_solo', '{title}, by {handle}. Breathe out. That''s the only instruction.', null, null),
  ('hush_intro_solo_11', 'chill', 'intro_solo', 'Here''s {title}. From {handle}. Try this one with the window open.', null, null),
  ('hush_intro_solo_12', 'chill', 'intro_solo', '{title}, by {handle}. I won''t explain it. I''d only be standing in the doorway.', null, null),
  ('hush_intro_solo_13', 'chill', 'intro_solo', 'This is {title}, by {handle}. Pretend you found this in the pocket of an old coat.', null, null),
  ('hush_intro_solo_14', 'chill', 'intro_solo', '{title}, by {handle}. If you''re reading, keep reading. This can sit beside you.', null, null),
  ('hush_intro_solo_15', 'chill', 'intro_solo', 'Here''s {title}. From {handle}. Listen for the part you''d hum later. Everyone picks a different one.', null, null),
  ('hush_intro_solo_16', 'chill', 'intro_solo', '{title}, by {handle}. Let the kettle finish. Then this.', null, null),
  ('hush_intro_solo_17', 'chill', 'intro_solo', 'This is {title}, by {handle}. Think of one person. Don''t say who.', null, null),
  ('hush_intro_solo_18', 'chill', 'intro_solo', '{title}, by {handle}. It''s all right if your mind wanders. Take the song with you.', null, null),
  ('hush_intro_solo_19', 'chill', 'intro_solo', '{handle} made this. It''s called {title}. I said the name to myself a few times before I said it to you.', null, null),
  ('hush_intro_solo_20', 'chill', 'intro_solo', '{title}, by {handle}. Less of me. More of this.', null, null),
  ('hush_intro_solo_21', 'chill', 'intro_solo', 'This is {title}, by {handle}. For whoever has their forehead against a bus window right now.', null, null),
  ('hush_intro_solo_22', 'chill', 'intro_solo', '{title}, by {handle}. For anybody folding shirts in a quiet house.', null, null),
  ('hush_intro_solo_23', 'chill', 'intro_solo', 'Here''s {title}. From {handle}. For the one who got there first, and is waiting on everybody else.', null, null),
  ('hush_intro_solo_24', 'chill', 'intro_solo', '{title}, by {handle}. There''s no test after this.', null, null),
  ('hush_intro_solo_25', 'chill', 'intro_solo', 'This is {title}, by {handle}. Try to hear the room behind the song.', null, null),
  ('hush_intro_solo_26', 'chill', 'intro_solo', '{title}, by {handle}. Here is a small thing for you to keep.', null, null),
  ('hush_intro_solo_27', 'chill', 'intro_solo', 'Here''s {title}. From {handle}. Rest your eyes on something far away.', null, null),
  ('hush_intro_solo_28', 'chill', 'intro_solo', '{title}, by {handle}. You''ve answered enough people today.', null, null),
  ('hush_intro_solo_29', 'chill', 'intro_solo', 'This is {title}, by {handle}. Your tea is probably cold. Drink it anyway.', null, null),
  ('hush_intro_solo_30', 'chill', 'intro_solo', '{title}, by {handle}. Take your shoes off, if you''re somewhere you can.', null, null),
  ('hush_outro_01', 'chill', 'outro', 'That was {prev_title}. By {prev_handle}. Let it settle. This is {title}, by {handle}.', null, null),
  ('hush_outro_02', 'chill', 'outro', '{prev_handle}, just then. Somebody new now. {title}, by {handle}.', null, null),
  ('hush_outro_03', 'chill', 'outro', 'That was {prev_title}. By {prev_handle}. I didn''t want to talk over the end of it. Here''s {title}. From {handle}.', null, null),
  ('hush_outro_04', 'chill', 'outro', '{prev_handle}, just then. If it stayed with you, let them know. This is {title}, by {handle}.', null, null),
  ('hush_outro_05', 'chill', 'outro', 'That was {prev_title}. Keep a little of it. Now {title}, by {handle}.', null, null),
  ('hush_outro_06', 'chill', 'outro', 'That was {prev_title}. By {prev_handle}. Another hand, another lamp. {title}, by {handle}.', null, null),
  ('hush_outro_07', 'chill', 'outro', '{prev_handle}, just then. I''d have stayed longer. Here''s {title}. From {handle}.', null, null),
  ('hush_outro_08', 'chill', 'outro', 'That was {prev_title}. You can go back to it any time. This is {title}, by {handle}.', null, null),
  ('hush_outro_same_01', 'chill', 'outro_same', 'That was {prev_title}. We''ll stay with {handle}. This one is {title}.', null, null),
  ('hush_outro_same_02', 'chill', 'outro_same', 'That was {prev_title}. {handle} has the next one too. This one is {title}.', null, null),
  ('hush_outro_same_03', 'chill', 'outro_same', 'That was {prev_title}. Don''t get up. {handle} again. This one is {title}.', null, null),
  ('hush_outro_same_04', 'chill', 'outro_same', 'That was {prev_title}. There''s another room to this house, and {handle} has the key. This one is {title}.', null, null),
  ('hush_outro_same_05', 'chill', 'outro_same', 'That was {prev_title}. I''d like to hear what {handle} says next. This one is {title}.', null, null),
  ('hush_outro_same_06', 'chill', 'outro_same', 'That was {prev_title}. One more from the same drawer. This one is {title}.', null, null),
  ('hush_outro_same_07', 'chill', 'outro_same', 'That was {prev_title}. {handle}, a little longer. This one is {title}.', null, null),
  ('hush_outro_same_08', 'chill', 'outro_same', 'That was {prev_title}. Turn the page. This one is {title}.', null, null),
  ('hush_outro_same_09', 'chill', 'outro_same', 'That was {prev_title}. Someone''s still at the door. {handle} again. This one is {title}.', null, null),
  ('hush_station_id_01', 'chill', 'station_id', 'You''re on {station}. I''m {host}. That''s all you need to know.', null, null),
  ('hush_station_id_02', 'chill', 'station_id', 'Somebody else is hearing this at the very same second. I like thinking about that.', null, null),
  ('hush_station_id_03', 'chill', 'station_id', 'I keep my voice down. It makes people lean in.', null, null),
  ('hush_station_id_04', 'chill', 'station_id', 'You can stay as long as you want. Nobody''s stacking the chairs.', null, null),
  ('hush_station_id_05', 'chill', 'station_id', '{station}. For when you want company, and you don''t want conversation.', null, null),
  ('hush_station_id_06', 'chill', 'station_id', 'If today was a lot, you can set it on the floor for a while.', null, null),
  ('hush_station_id_07', 'chill', 'station_id', 'Did you ever notice how a song changes when you hear it from the next room?', null, null),
  ('hush_station_id_08', 'chill', 'station_id', 'There''s a kind of quiet right after a song ends. I try not to step on it.', null, null),
  ('hush_station_id_09', 'chill', 'station_id', 'I''m {host}. I''ll tell you the names. You don''t have to remember them.', null, null),
  ('hush_station_id_10', 'chill', 'station_id', 'You don''t owe anyone an opinion about a song. You can just have it on.', null, null),
  ('hush_station_id_11', 'chill', 'station_id', 'Some people listen with their eyes on the ceiling. That counts as doing something.', null, null),
  ('hush_station_id_12', 'chill', 'station_id', 'A good song makes the dishes take exactly as long as they should.', null, null),
  ('hush_station_id_13', 'chill', 'station_id', 'If you''ve listened to one song forty times this week, you''re in the right place. {station}.', null, null),
  ('hush_station_id_14', 'chill', 'station_id', 'There are songs here that hardly anyone has heard. You could be the one who tells somebody.', null, null),
  ('hush_station_id_15', 'chill', 'station_id', 'When you find one you like, press the heart. Then it''s yours, and you can find it again.', null, null),
  ('hush_station_id_16', 'chill', 'station_id', 'Water the plant. You know the one.', null, null),
  ('hush_station_id_17', 'chill', 'station_id', 'Call this a break, if anyone asks. {station}.', null, null),
  ('hush_station_id_18', 'chill', 'station_id', 'I used to think quiet songs were sad. Most of them are just paying attention.', null, null),
  ('hush_station_id_19', 'chill', 'station_id', 'If you have a song of your own, send it. I''ll be careful with it.', null, null),
  ('hush_station_id_20', 'chill', 'station_id', 'You''re breathing a little slower than when you got here. Or maybe that''s me.', null, null),
  ('hush_station_id_21', 'chill', 'station_id', 'One song, and all these different rooms it''s playing in right now.', null, null),
  ('hush_station_id_22', 'chill', 'station_id', 'I''m {host}. There''s nowhere we have to be.', null, null),
  ('hush_station_id_23', 'chill', 'station_id', 'What''s the smallest sound you can hear right now? That one. Keep it.', null, null),
  ('hush_station_id_24', 'chill', 'station_id', 'Good morning. You can start slowly. Nobody''s checking.', 6, 11),
  ('hush_station_id_25', 'chill', 'station_id', 'The light is just getting to the window here. {station}.', 6, 10),
  ('hush_station_id_26', 'chill', 'station_id', 'It''s the middle of the day. Lean back once before you go on.', 12, 16),
  ('hush_station_id_27', 'chill', 'station_id', 'The light goes gold about now, if you can get to a window.', 16, 19),
  ('hush_station_id_28', 'chill', 'station_id', 'It''s evening here. You can stop being useful.', 19, 24),
  ('hush_station_id_29', 'chill', 'station_id', 'Put the big light off. Leave the small one. {station}.', 20, 24),
  ('hush_station_id_30', 'chill', 'station_id', 'Whatever you didn''t finish today will still be there. Leave it there.', 21, 24),
  ('hush_late_01', 'chill', 'late', 'It''s late at the station. I''ll keep my voice down.', null, null),
  ('hush_late_02', 'chill', 'late', 'If you can''t sleep, you don''t have to try. You can just lie there and listen.', null, null),
  ('hush_late_03', 'chill', 'late', 'The cold side of the pillow is still there. Turn it over.', null, null),
  ('hush_late_04', 'chill', 'late', 'Somewhere a porch light is on for somebody who isn''t home yet.', null, null),
  ('hush_late_05', 'chill', 'late', 'Everything you''re worried about looks bigger at this hour. It will shrink by breakfast.', null, null),
  ('hush_late_06', 'chill', 'late', 'If you''re awake for someone else tonight, this is for you.', null, null),
  ('hush_late_07', 'chill', 'late', 'It''s after midnight. You made it through that one.', 0, 3),
  ('hush_late_08', 'chill', 'late', 'This is the quietest part of the night here. I didn''t want you to have it alone.', 3, 5),
  ('hush_late_09', 'chill', 'late', 'The birds start soon. We have a few songs before that.', 4, 6),
  ('hush_late_10', 'chill', 'late', 'You can fall asleep in the middle. I won''t take it personally.', null, null),
  ('hush_late_11', 'chill', 'late', 'The house makes its own sounds at night. Let it. You''re on {station}.', null, null),
  ('hush_late_12', 'chill', 'late', 'I''m {host}. I''m up too.', null, null),
  ('hush_block_open_01', 'chill', 'block_open', 'It''s {block} now. Take your time getting here. This is {title}, by {handle}.', null, null),
  ('hush_block_open_02', 'chill', 'block_open', 'This is {block}, on {station}. Here''s {title}. From {handle}.', null, null),
  ('hush_sign_on_01', 'chill', 'sign_on', 'I''m here again. {station}. Come back in.', null, null),
  ('hush_sign_on_02', 'chill', 'sign_on', 'It went quiet for a while. I didn''t mind. This is {host}, on {station}.', null, null),
  ('hush_sign_on_03', 'chill', 'sign_on', '{station}, and the light''s back on. I''m {host}.', null, null),
  ('hush_first_upload_01', 'chill', 'first_upload', 'This is the first time {handle} has been on here. Make some room. This one is {title}.', null, null),
  ('hush_first_upload_02', 'chill', 'first_upload', 'Someone new. {handle} sent their first song. This one is {title}.', null, null),
  ('hush_first_upload_03', 'chill', 'first_upload', 'It takes some nerve to send the first one. {title}, by {handle}.', null, null),
  ('hush_first_upload_04', 'chill', 'first_upload', 'Say hello to {handle}, quietly. It''s their first time here. This one is {title}.', null, null),
  ('pepper_intro_01', 'loud', 'intro', '{title}, by {handle}!', null, null),
  ('pepper_intro_02', 'loud', 'intro', 'Here comes {title}, by {handle}!', null, null),
  ('pepper_intro_03', 'loud', 'intro', 'It''s {handle}, with {title}!', null, null),
  ('pepper_intro_04', 'loud', 'intro', 'This is {handle}, and this is {title}!', null, null),
  ('pepper_intro_05', 'loud', 'intro', 'Incoming. {title}, by {handle}!', null, null),
  ('pepper_intro_06', 'loud', 'intro', 'Elbows in. Here comes {title}, by {handle}!', null, null),
  ('pepper_intro_07', 'loud', 'intro', 'Helmets on. {title}, by {handle}!', null, null),
  ('pepper_intro_08', 'loud', 'intro', 'Mind your drink. It''s {handle}, with {title}!', null, null),
  ('pepper_intro_09', 'loud', 'intro', 'Move the lamp. Here comes {title}, by {handle}!', null, null),
  ('pepper_intro_10', 'loud', 'intro', 'Oh, you''re in for it now. {title}, by {handle}!', null, null),
  ('pepper_intro_11', 'loud', 'intro', 'Ready? Doesn''t matter. It''s {handle}, with {title}!', null, null),
  ('pepper_intro_12', 'loud', 'intro', 'Three, two, never mind. {title}, by {handle}!', null, null),
  ('pepper_intro_13', 'loud', 'intro', 'Heads up. This is {handle}, and this is {title}!', null, null),
  ('pepper_intro_14', 'loud', 'intro', 'I''m not sorry. Here comes {title}, by {handle}!', null, null),
  ('pepper_intro_15', 'loud', 'intro', 'Clear the coffee table. {title}, by {handle}!', null, null),
  ('pepper_intro_solo_01', 'loud', 'intro_solo', '{title}, by {handle}! Warning. This song may cause air drums in people who do not own drums.', null, null),
  ('pepper_intro_solo_02', 'loud', 'intro_solo', 'Here comes {title}, by {handle}! Public service announcement. Your neighbors had their chance to complain.', null, null),
  ('pepper_intro_solo_03', 'loud', 'intro_solo', '{title}, by {handle}! If your speaker has a warranty, find the paperwork.', null, null),
  ('pepper_intro_solo_04', 'loud', 'intro_solo', 'It''s {handle}, with {title}! I was told to introduce this one calmly. I was told a lot of things.', null, null),
  ('pepper_intro_solo_05', 'loud', 'intro_solo', '{title}, by {handle}! Stretch your neck first. I mean it. Left side too.', null, null),
  ('pepper_intro_solo_06', 'loud', 'intro_solo', 'Here comes {title}, by {handle}! Eat well, sleep early, play the loud song. I''m good at one of those.', null, null),
  ('pepper_intro_solo_07', 'loud', 'intro_solo', '{title}, by {handle}! This is not background music. Try it and see what happens.', null, null),
  ('pepper_intro_solo_08', 'loud', 'intro_solo', 'It''s {handle}, with {title}! If anyone asks, it was already this loud when you got here.', null, null),
  ('pepper_intro_solo_09', 'loud', 'intro_solo', '{title}, by {handle}! Do not play this while parallel parking.', null, null),
  ('pepper_intro_solo_10', 'loud', 'intro_solo', 'Here comes {title}, by {handle}! Somebody''s cat just left the room. Good instincts.', null, null),
  ('pepper_intro_solo_11', 'loud', 'intro_solo', '{title}, by {handle}! Tie your shoes. No reason.', null, null),
  ('pepper_intro_solo_12', 'loud', 'intro_solo', 'It''s {handle}, with {title}! I''d say brace yourself, but it''s funnier if you don''t.', null, null),
  ('pepper_intro_solo_13', 'loud', 'intro_solo', '{title}, by {handle}! You can nod politely, or you can do it properly.', null, null),
  ('pepper_intro_solo_14', 'loud', 'intro_solo', 'Here comes {title}, by {handle}! I had a nice calm song picked out. I lost it. Oh well.', null, null),
  ('pepper_intro_solo_15', 'loud', 'intro_solo', '{title}, by {handle}! If you''re in a meeting on mute, keep a straight face. Good luck.', null, null),
  ('pepper_intro_solo_16', 'loud', 'intro_solo', 'It''s {handle}, with {title}! Your coffee''s about to have rings in it.', null, null),
  ('pepper_intro_solo_17', 'loud', 'intro_solo', '{title}, by {handle}! Let''s annoy somebody upstairs.', null, null),
  ('pepper_intro_solo_18', 'loud', 'intro_solo', 'Here comes {title}, by {handle}! The volume goes to ten. Why did you stop at six?', null, null),
  ('pepper_intro_solo_19', 'loud', 'intro_solo', '{title}, by {handle}! No slow dancing. House rules.', null, null),
  ('pepper_intro_solo_20', 'loud', 'intro_solo', 'It''s {handle}, with {title}! I''ve got good news and loud news. Same news, actually.', null, null),
  ('pepper_intro_solo_21', 'loud', 'intro_solo', '{title}, by {handle}! Please keep your arms inside the car until the song comes to a complete stop.', null, null),
  ('pepper_intro_solo_22', 'loud', 'intro_solo', 'Here comes {title}, by {handle}! Whatever you hear next, it''s supposed to sound like that.', null, null),
  ('pepper_intro_solo_23', 'loud', 'intro_solo', '{title}, by {handle}! I asked for a raise. They gave me this song. Fair trade.', null, null),
  ('pepper_intro_solo_24', 'loud', 'intro_solo', 'It''s {handle}, with {title}! Drop what you''re holding. Unless it''s a baby. Or soup.', null, null),
  ('pepper_intro_solo_25', 'loud', 'intro_solo', '{title}, by {handle}! This is your last chance to be a reasonable person today.', null, null),
  ('pepper_intro_solo_26', 'loud', 'intro_solo', 'Here comes {title}, by {handle}! Call your mom first. Then come back for this.', null, null),
  ('pepper_intro_solo_27', 'loud', 'intro_solo', '{title}, by {handle}! Whoever left me in charge, thank you, and also, why?', null, null),
  ('pepper_intro_solo_28', 'loud', 'intro_solo', 'It''s {handle}, with {title}! If a picture falls off the wall, leave it. It wanted to go.', null, null),
  ('pepper_intro_solo_29', 'loud', 'intro_solo', '{title}, by {handle}! Chew your food first. I''m not doing that paperwork again.', null, null),
  ('pepper_intro_solo_30', 'loud', 'intro_solo', 'Here comes {title}, by {handle}! Somebody hold my snacks.', null, null),
  ('pepper_intro_solo_31', 'loud', 'intro_solo', '{title}, by {handle}! Roll the windows up. Actually, no. Down. All of them.', null, null),
  ('pepper_outro_01', 'loud', 'outro', 'That was {prev_title}, and I need to sit down! I won''t, though. Here comes {title}, by {handle}!', null, null),
  ('pepper_outro_02', 'loud', 'outro', 'Everybody thank {prev_handle}. Louder. Okay, next. {title}, by {handle}!', null, null),
  ('pepper_outro_03', 'loud', 'outro', 'That was {prev_title}, and I have no notes! It''s {handle}, with {title}!', null, null),
  ('pepper_outro_04', 'loud', 'outro', 'Everybody thank {prev_handle}. Now run, because here''s another one. Here comes {title}, by {handle}!', null, null),
  ('pepper_outro_05', 'loud', 'outro', 'That was {prev_title}, and the plants are fine! Probably. {title}, by {handle}!', null, null),
  ('pepper_outro_06', 'loud', 'outro', 'Everybody thank {prev_handle}. Who''s next? Don''t push. It''s {handle}, with {title}!', null, null),
  ('pepper_outro_07', 'loud', 'outro', 'That was {prev_title}, and nobody got hurt! Let''s try again. {title}, by {handle}!', null, null),
  ('pepper_outro_08', 'loud', 'outro', 'Everybody thank {prev_handle}. I''d hug them, but I''m busy. Here comes {title}, by {handle}!', null, null),
  ('pepper_outro_same_01', 'loud', 'outro_same', 'That was {prev_title}, and we''re not finished with you. Now it''s {title}!', null, null),
  ('pepper_outro_same_02', 'loud', 'outro_same', 'That was {prev_title}. You thought that was it? That''s cute. Now it''s {title}!', null, null),
  ('pepper_outro_same_03', 'loud', 'outro_same', 'That was {prev_title}. Same suspect, new crime. Now it''s {title}!', null, null),
  ('pepper_outro_same_04', 'loud', 'outro_same', 'That was {prev_title}. {handle} found the keys again. Now it''s {title}!', null, null),
  ('pepper_outro_same_05', 'loud', 'outro_same', 'That was {prev_title}. I tried to take the microphone back. {handle} won. Now it''s {title}!', null, null),
  ('pepper_outro_same_06', 'loud', 'outro_same', 'That was {prev_title}. No break. Breaks are for other stations. Now it''s {title}!', null, null),
  ('pepper_outro_same_07', 'loud', 'outro_same', 'That was {prev_title}. Somebody check on {handle}. Never mind. Now it''s {title}!', null, null),
  ('pepper_outro_same_08', 'loud', 'outro_same', 'That was {prev_title}. {handle} brought seconds. Hold out your plate. Now it''s {title}!', null, null),
  ('pepper_outro_same_09', 'loud', 'outro_same', 'That was {prev_title}. We are not slowing down and you can''t make us. Now it''s {title}!', null, null),
  ('pepper_station_id_01', 'loud', 'station_id', 'You''re on {station}! I''m {host}, and I''ve had too much of everything.', null, null),
  ('pepper_station_id_02', 'loud', 'station_id', 'This is {station}! If you came here to concentrate, I have bad news.', null, null),
  ('pepper_station_id_03', 'loud', 'station_id', 'I''m {host}. My doctor said avoid stress, so I gave mine to you.', null, null),
  ('pepper_station_id_04', 'loud', 'station_id', '{station}! Somebody has to do it, and I was the only one who wanted to.', null, null),
  ('pepper_station_id_05', 'loud', 'station_id', 'Free advice from {host}. Never lend out your good headphones. You''ll get back one ear.', null, null),
  ('pepper_station_id_06', 'loud', 'station_id', 'Lost and found update. One shoe, two hats, and somebody''s dignity. Ask at the front.', null, null),
  ('pepper_station_id_07', 'loud', 'station_id', '{station}! Where the quiet part is somebody else''s department.', null, null),
  ('pepper_station_id_08', 'loud', 'station_id', 'Did you know you burn calories by being annoyed? Your neighbor''s doing great.', null, null),
  ('pepper_station_id_09', 'loud', 'station_id', 'I''m {host}. I don''t have an indoor voice. I have a microphone.', null, null),
  ('pepper_station_id_10', 'loud', 'station_id', 'Small complaint. Nobody makes a chair you can jump on anymore.', null, null),
  ('pepper_station_id_11', 'loud', 'station_id', 'If you can read the clock, you''re standing too still. You''re on {station}!', null, null),
  ('pepper_station_id_12', 'loud', 'station_id', 'To whoever keeps asking me to play something relaxing. No. Love you. No.', null, null),
  ('pepper_station_id_13', 'loud', 'station_id', 'Today''s weather is loud, with a chance of louder. This is {station}!', null, null),
  ('pepper_station_id_14', 'loud', 'station_id', 'I''m {host}, and I approve this mess.', null, null),
  ('pepper_station_id_15', 'loud', 'station_id', 'Quick poll. Is it the song, or is your washing machine walking again?', null, null),
  ('pepper_station_id_16', 'loud', 'station_id', 'If it''s stuck in your head by dinner, that''s rent. It lives there now.', null, null),
  ('pepper_station_id_17', 'loud', 'station_id', 'Made something too weird for your friends? Send it here. We''re not your friends. We''re better.', null, null),
  ('pepper_station_id_18', 'loud', 'station_id', 'Press the heart if you like it. Press it gently. I know how you get.', null, null),
  ('pepper_station_id_19', 'loud', 'station_id', 'Somebody''s first time hearing {station} is right now. Everybody act normal. No, not like that.', null, null),
  ('pepper_station_id_20', 'loud', 'station_id', 'I''ve been asked to remind you to blink.', null, null),
  ('pepper_station_id_21', 'loud', 'station_id', 'You can comment on the exact second it got you. Point at it. Name the second.', null, null),
  ('pepper_station_id_22', 'loud', 'station_id', 'House rules on {station}. One, no whispering. Two, I forgot two.', null, null),
  ('pepper_station_id_23', 'loud', 'station_id', 'Hydrate! That wasn''t a joke. I just said it loud.', null, null),
  ('pepper_station_id_24', 'loud', 'station_id', 'Good morning! That''s the nicest I can say it. Get up.', 6, 10),
  ('pepper_station_id_25', 'loud', 'station_id', 'Who needs an alarm clock? You have me. I''m worse.', 6, 10),
  ('pepper_station_id_26', 'loud', 'station_id', 'It''s lunchtime at the station. Chew on the beat and nobody gets hurt.', 12, 15),
  ('pepper_station_id_27', 'loud', 'station_id', 'Are you yawning? In front of me? At this hour?', 14, 17),
  ('pepper_station_id_28', 'loud', 'station_id', 'If you''re driving home, both hands. Drum with your feet. No, not that foot.', 16, 19),
  ('pepper_station_id_29', 'loud', 'station_id', 'It''s evening! Everyone sensible has gone to sit down. Good. More room.', 19, 23),
  ('pepper_station_id_30', 'loud', 'station_id', 'You''ve got plans tomorrow. That sounds like a tomorrow problem. {station}!', 20, 24),
  ('pepper_late_01', 'loud', 'late', 'It''s late, so I''ll whisper. Just kidding. I don''t know how.', null, null),
  ('pepper_late_02', 'loud', 'late', 'If the neighbors are asleep, put your headphones on. I''m loud, I''m not a monster.', null, null),
  ('pepper_late_03', 'loud', 'late', 'Go to bed. You won''t, though, will you? Great. Sit down.', null, null),
  ('pepper_late_04', 'loud', 'late', 'It''s after midnight. Anything you do now counts as tomorrow''s fault.', 0, 3),
  ('pepper_late_05', 'loud', 'late', 'It''s after three in the morning here and I feel amazing. That can''t be good.', 3, 5),
  ('pepper_late_06', 'loud', 'late', 'Somebody''s about to get up for a run. Let''s not think about those people.', 4, 6),
  ('pepper_late_07', 'loud', 'late', 'Night shift, this one''s for your forklift. Drive it nicely.', null, null),
  ('pepper_late_08', 'loud', 'late', 'I can hear you opening that bag of chips. Commit to it. One big rip.', null, null),
  ('pepper_late_09', 'loud', 'late', 'Your bed misses you. Your bed can wait its turn. {station}!', null, null),
  ('pepper_late_10', 'loud', 'late', 'Somebody on this station has a meeting at eight. Nobody tell them what time it is.', null, null),
  ('pepper_late_11', 'loud', 'late', 'This is the best hour. No emails, no witnesses.', null, null),
  ('pepper_block_open_01', 'loud', 'block_open', 'It''s {block} now, and nobody can stop it! {title}, by {handle}!', null, null),
  ('pepper_block_open_02', 'loud', 'block_open', 'This is {block} on {station}! Grab something solid. Here comes {title}, by {handle}!', null, null),
  ('pepper_sign_on_01', 'loud', 'sign_on', 'We''re back! I''m {host}, and I didn''t touch anything. This is {station}!', null, null),
  ('pepper_sign_on_02', 'loud', 'sign_on', '{station}, on again! I kicked the box and it worked.', null, null),
  ('pepper_sign_on_03', 'loud', 'sign_on', 'Did it get quiet? I hated that. {host} here, and we''re never doing it again.', null, null),
  ('pepper_first_upload_01', 'loud', 'first_upload', 'Fresh meat! I mean, welcome, {handle}! Now it''s {title}!', null, null),
  ('pepper_first_upload_02', 'loud', 'first_upload', 'First timer on {station}! Everybody yell for {handle}. Now it''s {title}!', null, null),
  ('pepper_first_upload_03', 'loud', 'first_upload', 'Somebody new just kicked the door in. It''s {handle}, with {title}!', null, null),
  ('pepper_first_upload_04', 'loud', 'first_upload', 'First song, first time, no going back. {title}, by {handle}!', null, null),
  ('pops_tag_01', 'second', 'tag', 'I''ve heard a lot of songs, kid. Leave this one on.', null, null),
  ('pops_tag_02', 'second', 'tag', 'My knee says this is a good one. My knee''s never wrong.', null, null),
  ('pops_tag_03', 'second', 'tag', 'I came in for a sandwich and now I''m staying.', null, null),
  ('pops_tag_04', 'second', 'tag', 'Scoot over. I want to hear this.', null, null),
  ('pops_tag_05', 'second', 'tag', 'Don''t tell the others, but I hum this one.', null, null),
  ('pops_tag_06', 'second', 'tag', 'That''ll do. That''ll do nicely.', null, null),
  ('pops_tag_07', 'second', 'tag', 'Turn me down and turn that up.', null, null),
  ('pops_tag_08', 'second', 'tag', 'I don''t know what the kids call this. I call it Tuesday.', null, null),
  ('pops_tag_09', 'second', 'tag', 'I had a hat like this song once.', null, null),
  ('pops_tag_10', 'second', 'tag', 'You can''t hurry a pot of beans or a good song.', null, null),
  ('pops_tag_11', 'second', 'tag', 'Now that''s how you walk into a room.', null, null),
  ('pops_tag_12', 'second', 'tag', 'I''d have bought this on a cassette. Twice.', null, null),
  ('pops_tag_13', 'second', 'tag', 'Hold my coffee. Actually, don''t. I need it.', null, null),
  ('pops_tag_14', 'second', 'tag', 'I knew a fella who danced to this. Badly. Happiest man I ever met.', null, null),
  ('pops_tag_15', 'second', 'tag', 'You ever hear something and forget where you parked?', null, null),
  ('pops_tag_16', 'second', 'tag', 'Good bones on this one.', null, null),
  ('pops_tag_17', 'second', 'tag', 'I fell asleep in the last one. Not this one.', null, null),
  ('pops_tag_18', 'second', 'tag', 'If this were a pie, I''d have a second slice.', null, null),
  ('pops_tag_19', 'second', 'tag', 'Somebody''s foot is tapping. It''s mine.', null, null),
  ('pops_tag_20', 'second', 'tag', 'I only came over here to fix the chair.', null, null),
  ('pops_tag_21', 'second', 'tag', 'Back in my day we had this same feeling. It just cost a quarter.', null, null),
  ('pops_tag_22', 'second', 'tag', 'Don''t mind me. I''m just standing near the speaker.', null, null),
  ('pops_tag_23', 'second', 'tag', 'I told you. Didn''t I tell you?', null, null),
  ('pops_tag_24', 'second', 'tag', 'This is where I''d point at the radio and nod.', null, null),
  ('pops_tag_25', 'second', 'tag', 'My advice? Hush up and listen. That goes for me too.', null, null),
  ('pops_tag_26', 'second', 'tag', 'Save me a dance. A slow one. I''ve got one good hip.', null, null),
  ('pops_tag_27', 'second', 'tag', 'I''d write home about this, if home checked its mail.', null, null),
  ('pops_tag_28', 'second', 'tag', 'That''s going on the list. I keep a list.', null, null),
  ('pops_tag_29', 'second', 'tag', 'I can''t sing, so I''m glad somebody did something about it.', null, null),
  ('pops_tag_30', 'second', 'tag', 'Ah, go on then. One more.', null, null),
  ('pops_tag_31', 'second', 'tag', 'Whoever made this, I hope they''re eating properly.', null, null),
  ('pops_tag_32', 'second', 'tag', 'You could fix a fence to this.', null, null),
  ('pops_tag_33', 'second', 'tag', 'This one knows where it''s going. I like that in a song.', null, null),
  ('pops_tag_34', 'second', 'tag', 'There''s always a good one right when I''ve got my coat on.', null, null),
  ('pops_tag_35', 'second', 'tag', 'Somebody raised this song right.', null, null),
  ('pops_tag_36', 'second', 'tag', 'I''ve got nothing to add. I just like being included.', null, null),
  ('pops_tag_37', 'second', 'tag', 'Let it cook.', null, null),
  ('pops_tag_38', 'second', 'tag', 'I''m writing this name on my hand so I don''t lose it.', null, null),
  ('pops_tag_39', 'second', 'tag', 'Ooh. Hello there.', null, null),
  ('pops_tag_40', 'second', 'tag', 'My granddad would have hated this. So that''s a yes from me.', null, null),
  ('pops_tag_41', 'second', 'tag', 'Everybody act like you''ve heard it before.', null, null),
  ('pops_tag_42', 'second', 'tag', 'I''d pay full price for that. And I never pay full price.', null, null),
  ('pops_tag_43', 'second', 'tag', 'You hear that? No, listen. That.', null, null),
  ('pops_tag_44', 'second', 'tag', 'I was about to complain about something. It''s gone now.', null, null)
on conflict (id) do update set host_id = excluded.host_id, kind = excluded.kind, line = excluded.line, from_hour = excluded.from_hour, to_hour = excluded.to_hour;
