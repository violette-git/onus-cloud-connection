-- Undo for 20261226200000_onus_tester_call_flag.sql. Run by hand, once, only if the switch has to go.
-- Removing the row stops the tester call too: the worker reads a missing switch as off.
-- Posts already in Discord #general stay until someone deletes them there.
delete from public.feature_flags where key = 'discord_tester_call';
