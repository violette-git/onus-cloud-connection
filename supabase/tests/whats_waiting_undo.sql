-- Undo for 20261228220000_onus_whats_waiting.sql. Put the earlier website and app back first: the new ones ask for it.
drop function if exists public.whats_waiting(timestamptz);
