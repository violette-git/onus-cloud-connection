-- Takes 20261231190000_onus_tokens.sql back out. Put the earlier website and app back first: every balance goes with it.
-- To only hide tokens and stop adding, turn the switch "tokens" off instead.
delete from public.feature_flags where key = 'tokens';
drop function if exists public.tokens_of(uuid), public.tokens_for_request(uuid), public.token_rules(), public.my_tokens(), public.admin_tokens(uuid), public.admin_token_take(bigint, text);
drop schema if exists token_private cascade;
