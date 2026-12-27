-- Takes 20261227080000_onus_together.sql back out. Every party, crew, city, mentor question and invite is deleted.
drop trigger if exists party_tell on public.radio_plays;
do $$
declare r record;
begin
  -- party_json takes a row of parties, so it goes before the table.
  for r in select p.oid::regprocedure::text f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname ~ '^(party|crew|city|mentor|invite|together)_' loop
    execute 'drop function if exists ' || r.f || ' cascade';
  end loop;
end $$;
drop table if exists public.party_messages, public.party_people, public.party_songs, public.parties, public.crew_people, public.crews, public.artist_cities, public.mentor_asks, public.mentor_offers, public.invited;
delete from public.notifications where kind in ('party_soon', 'crew_ask', 'crew_in', 'mentor_ask', 'mentor_yes', 'invite_in');
delete from public.reports where target_type in ('party', 'party_message', 'crew', 'mentor');
