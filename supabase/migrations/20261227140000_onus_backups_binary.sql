-- The data service only sends raw bytes when the function's return type is named after the media type.
do $$ begin
  if not exists (select 1 from pg_catalog.pg_type where typnamespace = 'public'::regnamespace and typname = 'application/octet-stream') then
    create domain public."application/octet-stream" as bytea;
  end if;
end $$;
drop function if exists public.backup_copy(text);
create function public.backup_copy(p_secret text) returns public."application/octet-stream"
language plpgsql volatile security definer set search_path = '' set statement_timeout = '110s' as $$
declare v_key text;
begin
  if not backup_private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select s.public_key into v_key from backup_private.settings s where s.id;
  if v_key is null then raise exception 'No key yet: the owner has not made one' using errcode = '55000'; end if;
  return extensions.pgp_pub_encrypt_bytea(convert_to(backup_private.dump(), 'UTF8'), extensions.dearmor(v_key), 'cipher-algo=aes256, compress-algo=2, compress-level=6');
end $$;
revoke all on function public.backup_copy(text) from public, authenticated, service_role;
grant execute on function public.backup_copy(text) to anon;
notify pgrst, 'reload schema';
