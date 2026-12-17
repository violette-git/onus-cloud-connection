-- Late Night Radio fix: a newly added (or restored) track joins the shuffle right away.
-- Before this, the plan (20+ minutes ahead) was built when only one track existed, so a second song
-- waited until that plan ran out. Now adding or restoring a track drops the plan after the current item
-- (keeping the song a current host break is introducing) and radio_now() rebuilds it with every active track.

create or replace function public.radio_replan() returns void
language plpgsql security definer set search_path = '' as $$
declare v_cur public.radio_plays%rowtype; v_now timestamptz := now();
begin
  perform pg_advisory_xact_lock(hashtextextended('onus:radio:schedule', 0));
  select * into v_cur from public.radio_plays
  where starts_at <= v_now and ends_at > v_now order by starts_at desc limit 1;
  if found and v_cur.kind = 'host' then
    delete from public.radio_plays
    where starts_at > v_now
      and not (kind = 'song' and track_id = v_cur.track_id and starts_at = v_cur.ends_at);
  else
    delete from public.radio_plays where starts_at > v_now;
  end if;
end $$;

create or replace function public.radio_tracks_added() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status = 'active' then
    perform public.radio_replan();
  elsif tg_op = 'UPDATE' and new.status = 'active' and old.status is distinct from 'active' then
    perform public.radio_replan();
  end if;
  return null;
end $$;
create trigger radio_tracks_added after insert or update of status on public.radio_tracks
  for each row execute function public.radio_tracks_added();

revoke all on function public.radio_replan() from public, anon, authenticated;
revoke all on function public.radio_tracks_added() from public, anon, authenticated;

-- Rebuild the current plan once so the songs already on the station start alternating now.
select public.radio_replan();
