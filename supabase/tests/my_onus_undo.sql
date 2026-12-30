-- Takes 20261230180000_onus_my_onus.sql back out. Put the earlier website and app back first.
drop trigger if exists notifications_skip_unused on public.notifications;
drop function if exists public.notifications_skip_unused();
drop table if exists public.my_onus;
