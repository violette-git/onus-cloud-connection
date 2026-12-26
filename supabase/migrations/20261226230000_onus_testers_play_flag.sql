-- ONUS: the switch that moves Discord app testers from the GitHub test build to a closed Google Play test.
-- On, "Get the app" in #tester-lounge gives two links (join the testers Google Group, then install from Google Play),
-- taken from the Pages settings TESTER_GROUP_URL and TESTER_PLAY_URL. Off, or with either link missing, it keeps
-- giving the GitHub test build. See src/discord/testers.ts. ONUS stores no email addresses for this.
--
-- It goes in OFF. Additive only: one row in public.feature_flags. Safe to run twice.
-- Undo: delete from public.feature_flags where key = 'discord_testers_play';
insert into public.feature_flags (key, enabled, label, description) values
  ('discord_testers_play', false, 'Discord testers: Google Play', 'On, approved Discord testers get the Google Group and Google Play links instead of the GitHub test build.')
on conflict (key) do nothing;
