-- Takes 20261226210000_onus_blocking.sql back out. Blocks people made stay in public.blocks.
drop trigger if exists messages_refuse_blocked on public.messages;
drop trigger if exists notifications_skip_blocked on public.notifications;
do $$ declare t text; begin
  foreach t in array array['posts','comments','forum_topics','forum_replies','collab_posts','collab_replies','song_requests','request_pitches','notifications'] loop
    execute format('drop policy if exists "blocked hidden" on public.%I', t);
  end loop;
end $$;
drop function if exists public.messages_refuse_blocked();
drop function if exists public.notifications_skip_blocked();
drop function if exists public.my_blocks();
