-- ONUS multi-tool uploads (Dec 21 2026): the content credential check result for a song's file.
-- After POST /radio/song-file the site worker asks the tool's own official checker about the file
-- (Suno: the public C2PA detect API; Eleven Music: ElevenLabs' Content Provenance API, only once the owner
-- adds its key) and records the answer here. The answer is signed by the worker with the same upload secret
-- song_file_add uses, so an artist can't set "verified" on their own song.
-- Additive only: one function, one trigger. Needs 20261221060000_onus_multitool_core.sql first.

-- p_ticket is '<expires epoch>.<hex HMAC-SHA256>' over 'p1|uid|song|status|source|expires'
-- (see provenanceTicket in src/radio/provenance.ts).
create or replace function public.song_provenance_set(p_song uuid, p_status text, p_source text, p_ticket text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_secret text; v_exp bigint; v_sig text; v_expect text; v_tool text;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if p_status is null or p_status not in ('verified','no_record','unclear','error') then
    raise exception 'That check result is not one ONUS knows';
  end if;
  if p_source is null or p_source not in ('suno_c2pa','eleven_watermark') then
    raise exception 'That check is not one ONUS knows';
  end if;
  if p_ticket is null or p_ticket !~ '^[0-9]{10}\.[0-9a-f]{64}$' then
    raise exception 'This check could not be verified';
  end if;
  v_exp := split_part(p_ticket, '.', 1)::bigint;
  v_sig := split_part(p_ticket, '.', 2);
  if v_exp < extract(epoch from now()) or v_exp > extract(epoch from now()) + 900 then
    raise exception 'This check took too long';
  end if;
  select made_with into v_tool from public.songs where id = p_song and owner_id = v_uid;
  if not found then raise exception 'You can only check your own ONUS songs'; end if;
  if (p_source = 'suno_c2pa' and v_tool <> 'suno') or (p_source = 'eleven_watermark' and v_tool <> 'eleven_music') then
    raise exception 'That check is for songs made with another tool';
  end if;
  if not exists (select 1 from public.radio_tracks where song_id = p_song and uploader_id = v_uid and status = 'active') then
    raise exception 'This song has no file to check';
  end if;
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'Song files are not switched on yet'; end if;
  v_expect := encode(extensions.hmac(format('p1|%s|%s|%s|%s|%s', v_uid, p_song, p_status, p_source, v_exp), v_secret, 'sha256'), 'hex');
  if v_sig <> v_expect then raise exception 'This check could not be verified'; end if;
  -- runs as the function owner, so songs_tool_guard lets these three columns through
  update public.songs
  set provenance_status = p_status, provenance_source = p_source, provenance_checked_at = now()
  where id = p_song;
end $$;
revoke all on function public.song_provenance_set(uuid, text, text, text) from public, anon;
grant execute on function public.song_provenance_set(uuid, text, text, text) to authenticated;

-- A removed file takes its check result with it (the next file gets its own check).
create or replace function public.radio_tracks_provenance_clear() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'removed' and old.status is distinct from 'removed'
     and not exists (select 1 from public.radio_tracks t where t.song_id = new.song_id and t.status = 'active' and t.id <> new.id) then
    update public.songs set provenance_status = null, provenance_source = null, provenance_checked_at = null
    where id = new.song_id and provenance_status is not null;
  end if;
  return new;
end $$;
revoke all on function public.radio_tracks_provenance_clear() from public, anon, authenticated;
drop trigger if exists radio_tracks_provenance_clear on public.radio_tracks;
create trigger radio_tracks_provenance_clear after update of status on public.radio_tracks
for each row execute function public.radio_tracks_provenance_clear();
