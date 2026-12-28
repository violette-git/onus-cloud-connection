-- Undo for 20261228230000_onus_test_invites.sql. Put the older website and app back first. It deletes the invites and the emails in them:
-- take those people off the tester list at Google by hand if they should leave the test. The three kinds stay allowed on notifications, which hurts nothing.
drop function if exists public.my_test_invite(), public.test_invite_answer(text, text), public.admin_test_invite(uuid), public.admin_test_state(uuid), public.admin_test_list(), public.admin_test_send(uuid[]), public.admin_test_taken_off(text[]), public.admin_test_set(text, text, text, text);
delete from public.notifications where kind in ('test_invite', 'test_link', 'test_yes');
drop table if exists public.app_test_invites, public.app_test_off, public.app_test_settings;
drop function if exists public.app_test_leaves();
