-- Takes 20261226050000_onus_host_voices.sql back out: the host is Vesper again, with no remarks. With it gone the
-- site keeps the hosts quiet. The remarks are deleted (a copy of what was put in is kept by the owner).
drop trigger if exists radio_plays_host on public.radio_plays;
drop function if exists public.radio_plays_host();
update public.radio_plays set host_generated = null where host_generated is not null;
create or replace function public.radio_channel_now(p_channel text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_now timestamptz := now(); v_ch text; v_items int; v_end timestamptz; v_n int; v_out jsonb;
        v_c public.radio_channels%rowtype; v_b record;
begin
  v_ch := public.radio_resolve_channel(p_channel);
  if v_ch is null then
    return jsonb_build_object('server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
      'on_air', false, 'track_count', 0, 'host', jsonb_build_object('name', 'Vesper'), 'items', '[]'::jsonb,
      'channel', null, 'block', null, 'next_block', null);
  end if;
  select * into v_c from public.radio_channels where id = v_ch;
  select count(*) into v_n from public.radio_channel_pool(v_ch);
  if v_n > 0 then
    select count(*), max(ends_at) into v_items, v_end from public.radio_plays where channel_id = v_ch and ends_at > v_now;
    if v_items < 5 or v_end is null or v_end < v_now + interval '10 minutes' then
      perform pg_advisory_xact_lock(hashtextextended('onus:radio:schedule', 0));
      perform public.radio_extend_channel(v_ch, v_now);
    end if;
  end if;

  with items as (
    select p.id, p.kind, p.starts_at, p.ends_at, coalesce(p.host_generated, p.host_line) as line,
           t.id as track_id, t.song_id, t.r2_key, t.car_r2_key, t.content_type, t.duration_ms, t.is_first_upload,
           t.explicit, s.title, s.cover_url, pr.handle
    from public.radio_plays p
    join public.radio_tracks t on t.id = p.track_id and t.status = 'active' and t.on_radio
    join public.songs s on s.id = t.song_id
    left join public.profiles pr on pr.id = t.uploader_id
    where p.channel_id = v_ch and p.ends_at > v_now
    order by p.starts_at
    limit 12
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id,
      'kind', i.kind,
      'starts_ms', floor(extract(epoch from i.starts_at) * 1000)::bigint,
      'ends_ms', floor(extract(epoch from i.ends_at) * 1000)::bigint,
      'line', case when i.kind = 'host' then i.line else (
        select coalesce(h.host_generated, h.host_line) from public.radio_plays h
        where h.kind = 'host' and h.channel_id = v_ch and h.track_id = i.track_id and h.ends_at = i.starts_at limit 1) end,
      'track', jsonb_build_object(
        'id', i.track_id, 'song_id', i.song_id, 'title', i.title, 'handle', i.handle,
        'audio_key', i.r2_key, 'car_audio_key', i.car_r2_key, 'content_type', i.content_type,
        'duration_ms', i.duration_ms, 'first_upload', i.is_first_upload, 'explicit', i.explicit,
        'cover_url', i.cover_url)
    ) order by i.starts_at), '[]'::jsonb)
  into v_out from items i;

  select * into v_b from public.radio_block_at(v_ch, v_now);
  return jsonb_build_object(
    'server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    'on_air', jsonb_array_length(v_out) > 0,
    'track_count', v_n,
    'host', jsonb_build_object('name', 'Vesper'),
    'channel', jsonb_build_object('id', v_c.id, 'name', v_c.name, 'live', v_c.live),
    'block', public.radio_block_json(v_b.id, v_b.name, v_b.tagline, v_b.starts_at, v_b.ends_at),
    'next_block', public.radio_next_block(v_ch, v_now),
    'items', v_out);
end $$;

create or replace function public.radio_lineup()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_now timestamptz := now(); v_out jsonb; v_opening jsonb;
begin
  with counted as materialized (
    select ch.*, (select count(*) from public.radio_channel_pool(ch.id)) as n
    from public.radio_channels ch where ch.enabled
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'tagline', c.tagline, 'genres', to_jsonb(c.genres), 'live', c.live, 'sort', c.sort,
      'track_count', c.n,
      'blocks', coalesce((select jsonb_agg(jsonb_build_object(
          'id', b.id, 'name', b.name, 'tagline', b.tagline, 'start_min', b.start_min, 'end_min', b.end_min,
          'days', to_jsonb(b.days), 'genres', to_jsonb(b.genres), 'lean', b.lean) order by b.start_min, b.id)
        from public.radio_blocks b where b.channel_id = c.id), '[]'::jsonb),
      'block_now', (select public.radio_block_json(x.id, x.name, x.tagline, x.starts_at, x.ends_at)
                    from public.radio_block_at(c.id, v_now) x),
      'block_next', public.radio_next_block(c.id, v_now)
    ) order by c.sort, c.id) filter (where c.live or c.n >= c.min_songs), '[]'::jsonb),
    coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'tagline', c.tagline, 'genres', to_jsonb(c.genres), 'sort', c.sort,
      'have', c.n, 'need', c.min_songs
    ) order by c.sort, c.id) filter (where c.show_closed and not c.live and c.n < c.min_songs), '[]'::jsonb)
  into v_out, v_opening from counted c;
  return jsonb_build_object('version', 1, 'station', 'ONUS Radio', 'tz', public.radio_tz(),
    'host', jsonb_build_object('name', 'Vesper'),
    'server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    'channels', v_out, 'opening', v_opening);
end $$;

drop function if exists public.admin_hosts_set(jsonb);
drop function if exists public.radio_hosts_cast();
drop function if exists public.radio_remarks(uuid);
drop function if exists public.radio_remarks_for(uuid, text);
drop function if exists public.radio_host_pick(text, text[]);
alter table public.radio_plays drop column if exists host_id;
drop table if exists public.radio_song_remarks, public.radio_host_settings, public.radio_host_cast, public.radio_hosts;
update public.radio_host_lines set line = replace(line, '{host}', 'Vesper') where line like '%{host}%';
update public.radio_host_lines set line = 'From {prev_handle} to {handle}. That was {prev_title}, and this is {title}.' where id = 'outro_08';
update public.radio_host_lines set line = '{handle} sent us {title}. Let''s hear it.' where id = 'intro_04';
update public.radio_host_lines set line = '{title}. That''s the name. {handle} made it. Here it is.' where id = 'intro_07';
update public.feature_flags set description = 'Off skips host breaks on the radio even when the keys are set.' where key = 'hosts';
