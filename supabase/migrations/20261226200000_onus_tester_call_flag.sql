-- ONUS: the switch for the Discord tester call (the ONUS bot asks for app testers in #general twice a day,
-- pointing to #app-testers; see src/discord/testerCall.ts). It goes in OFF: the owner turns it on in /admin/flags.
--
-- Unlike the site's other switches, the worker reads a missing or unreadable row as OFF, so nothing posts until
-- this row exists and says enabled.
--
-- Additive only: one row in public.feature_flags. Safe to run twice (an existing row is left as it is).
-- Undo: supabase/tests/tester_call_flag_undo.sql
insert into public.feature_flags (key, enabled, label, description) values
  ('discord_tester_call', false, 'Discord tester call', 'On, the ONUS bot asks for app testers in Discord #general twice a day.')
on conflict (key) do nothing;
