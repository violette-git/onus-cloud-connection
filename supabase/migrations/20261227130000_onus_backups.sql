-- ONUS nightly backups.
--
-- A small timer on Cloudflare (tools/backups/worker.js) asks this database for a copy of itself once a
-- night. The copy is written here, squeezed and LOCKED here (OpenPGP, to the owner's public key), and
-- only the locked bytes leave the database. The key that opens it is never on a server.
--
-- Who may ask: only someone holding the timer's secret. This database keeps just its SHA-256.
-- What a copy holds: every schema ONUS made (tables, rows, functions, views, rules, triggers, grants),
-- plus the sign-in accounts. Left out on purpose: live sign-in tokens, so an old copy can't sign anyone in.
-- The copy is plain SQL that psql can load. Restore guide: tools/backups/RESTORE.md

create schema if not exists backup_private;
revoke all on schema backup_private from public;

create table if not exists backup_private.settings (
  id boolean primary key default true check (id),
  secret_hash text check (secret_hash is null or secret_hash ~ '^[0-9a-f]{64}$'),
  public_key text,
  key_name text,
  keep_days int not null default 30 check (keep_days between 1 and 365),
  last_copy_at timestamptz
);
insert into backup_private.settings (id) values (true) on conflict (id) do nothing;

create table if not exists backup_private.runs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  ok boolean not null,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists runs_at on backup_private.runs (at desc);
alter table backup_private.settings enable row level security;
alter table backup_private.runs enable row level security;

-- Schemas ONUS owns. A new one is picked up by itself.
create or replace function backup_private.own_schemas() returns setof oid
language sql stable set search_path = '' as $$
  select n.oid from pg_catalog.pg_namespace n
  where n.nspname !~ '^pg_' and n.nspname not in ('information_schema', 'extensions', 'auth', 'storage', 'vault', 'realtime', 'graphql', 'graphql_public', 'pgbouncer', 'net', 'cron')
    and (n.nspname = 'public' or pg_catalog.pg_get_userbyid(n.nspowner) = 'postgres');
$$;

-- True when an extension made this object (those come back with the extension).
create or replace function backup_private.from_ext(p_class oid, p_obj oid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from pg_catalog.pg_depend d where d.classid = p_class and d.objid = p_obj and d.deptype = 'e');
$$;

-- Take every right away from the usual roles, then give back exactly what is granted today.
create or replace function backup_private.grants(p_what text, p_acl aclitem[], p_owner oid, p_cols text default '') returns text
language sql stable set search_path = '' as $$
  select case when p_cols = '' then format(E'REVOKE ALL ON %s FROM PUBLIC, anon, authenticated, service_role;\n', p_what) else '' end
    || coalesce((select string_agg(format(E'GRANT %s%s ON %s TO %s%s;\n', a.privilege_type, p_cols, p_what,
                   case when a.grantee = 0 then 'PUBLIC' else quote_ident(pg_catalog.pg_get_userbyid(a.grantee)) end,
                   case when a.is_grantable then ' WITH GRANT OPTION' else '' end), ''
                 order by a.grantee::regrole::text, a.privilege_type)
       from pg_catalog.aclexplode(p_acl) a where a.grantee <> p_owner), '');
$$;

-- Everything a table needs before its rows go in, and (part 2) everything that comes after.
create or replace function backup_private.dump_schema(p_part int) returns text
language plpgsql stable set search_path = '' set timezone = 'UTC' as $$
declare v text := ''; r record; s text;
begin
  if p_part = 1 then
    select v || coalesce(string_agg(format(E'CREATE SCHEMA IF NOT EXISTS %I;\n', n.nspname), '' order by n.nspname), '') into v
      from pg_catalog.pg_namespace n where n.oid in (select backup_private.own_schemas());
    select v || E'CREATE SCHEMA IF NOT EXISTS extensions;\n' || coalesce(string_agg(format(E'CREATE EXTENSION IF NOT EXISTS %I WITH SCHEMA %I;\n', e.extname, n.nspname), '' order by e.extname), '') into v
      from pg_catalog.pg_extension e join pg_catalog.pg_namespace n on n.oid = e.extnamespace
      where e.extname not in ('plpgsql', 'supabase_vault', 'pg_stat_statements', 'pg_graphql', 'pg_net', 'pg_cron');

    -- Types: word lists, checked types, record types.
    for r in select t.oid, t.typtype, t.typrelid, t.typbasetype, t.typtypmod, t.typnotnull, t.typdefault, n.nspname, t.typname
             from pg_catalog.pg_type t join pg_catalog.pg_namespace n on n.oid = t.typnamespace
             where n.oid in (select backup_private.own_schemas()) and not backup_private.from_ext('pg_catalog.pg_type'::regclass, t.oid)
               and (t.typtype in ('e', 'd') or (t.typtype = 'c' and exists (select 1 from pg_catalog.pg_class c where c.oid = t.typrelid and c.relkind = 'c')))
             order by case t.typtype when 'e' then 0 when 'd' then 1 else 2 end, n.nspname, t.typname
    loop
      if r.typtype = 'e' then
        select string_agg(quote_literal(e.enumlabel), ', ' order by e.enumsortorder) into s from pg_catalog.pg_enum e where e.enumtypid = r.oid;
        v := v || format(E'CREATE TYPE %I.%I AS ENUM (%s);\n', r.nspname, r.typname, s);
      elsif r.typtype = 'd' then
        select coalesce(string_agg(format(' CONSTRAINT %I %s', c.conname, pg_catalog.pg_get_constraintdef(c.oid)), '' order by c.conname), '') into s
          from pg_catalog.pg_constraint c where c.contypid = r.oid and c.contype = 'c';
        v := v || format(E'CREATE DOMAIN %I.%I AS %s%s%s%s;\n', r.nspname, r.typname, pg_catalog.format_type(r.typbasetype, r.typtypmod),
               case when r.typnotnull then ' NOT NULL' else '' end, coalesce(' DEFAULT ' || r.typdefault, ''), s);
      else
        select string_agg(format('%I %s', a.attname, pg_catalog.format_type(a.atttypid, a.atttypmod)), ', ' order by a.attnum) into s
          from pg_catalog.pg_attribute a where a.attrelid = r.typrelid and a.attnum > 0 and not a.attisdropped;
        v := v || format(E'CREATE TYPE %I.%I AS (%s);\n', r.nspname, r.typname, s);
      end if;
    end loop;

    -- Counters that are not part of an identity column.
    for r in select c.oid, n.nspname, c.relname, q.*
             from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace join pg_catalog.pg_sequence q on q.seqrelid = c.oid
             where c.relkind = 'S' and n.oid in (select backup_private.own_schemas())
               and not exists (select 1 from pg_catalog.pg_depend d where d.classid = 'pg_catalog.pg_class'::regclass and d.objid = c.oid and d.deptype in ('i', 'e'))
             order by n.nspname, c.relname
    loop
      v := v || format(E'CREATE SEQUENCE %I.%I AS %s INCREMENT BY %s MINVALUE %s MAXVALUE %s START WITH %s CACHE %s%s;\n', r.nspname, r.relname,
             pg_catalog.format_type(r.seqtypid, null), r.seqincrement, r.seqmin, r.seqmax, r.seqstart, r.seqcache, case when r.seqcycle then ' CYCLE' else '' end);
    end loop;

    -- Tables, views and functions, each after the ones it leans on.
    for r in
      with recursive node as (
        select 'pg_catalog.pg_class'::regclass::oid as cls, c.oid, case when c.relkind = 'v' then 'v' else 't' end as kind, n.nspname || '.' || c.relname as nm
          from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
          where c.relkind in ('r', 'v') and n.oid in (select backup_private.own_schemas()) and not backup_private.from_ext('pg_catalog.pg_class'::regclass, c.oid)
        union all
        select 'pg_catalog.pg_proc'::regclass::oid, p.oid, 'f', n.nspname || '.' || p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')'
          from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
          where p.prokind in ('f', 'p', 'w') and n.oid in (select backup_private.own_schemas()) and not backup_private.from_ext('pg_catalog.pg_proc'::regclass, p.oid)
      ), raw as (
        select d.classid as c1, d.objid as o1, d.refclassid as c2, d.refobjid as o2 from pg_catalog.pg_depend d where d.classid = 'pg_catalog.pg_proc'::regclass
        union all
        select 'pg_catalog.pg_class'::regclass, w.ev_class, d.refclassid, d.refobjid from pg_catalog.pg_depend d join pg_catalog.pg_rewrite w on d.classid = 'pg_catalog.pg_rewrite'::regclass and d.objid = w.oid
        union all
        select 'pg_catalog.pg_class'::regclass, f.adrelid, d.refclassid, d.refobjid from pg_catalog.pg_depend d join pg_catalog.pg_attrdef f on d.classid = 'pg_catalog.pg_attrdef'::regclass and d.objid = f.oid
          join pg_catalog.pg_attribute a on a.attrelid = f.adrelid and a.attnum = f.adnum and a.attgenerated <> ''
      ), edge as (
        select distinct x.o1, x.o2 from (
          select o1, o2 from raw where c2 in ('pg_catalog.pg_class'::regclass, 'pg_catalog.pg_proc'::regclass)
          union all
          select r2.o1, coalesce(nullif(t.typrelid, 0), nullif(e.typrelid, 0)) from raw r2 join pg_catalog.pg_type t on t.oid = r2.o2 left join pg_catalog.pg_type e on e.oid = t.typelem
            where r2.c2 = 'pg_catalog.pg_type'::regclass
        ) x join node a on a.oid = x.o1 join node b on b.oid = x.o2 where x.o1 <> x.o2
      ), depth as (
        select oid, 0 as lvl from node
        union
        select e.o1, d.lvl + 1 from depth d join edge e on e.o2 = d.oid where d.lvl < 60
      )
      select n.oid, n.kind, n.nm, max(d.lvl) as lvl from node n join depth d on d.oid = n.oid group by 1, 2, 3
      order by max(d.lvl), n.kind desc, n.nm collate "C"
    loop
      if r.kind = 'f' then
        v := v || pg_catalog.pg_get_functiondef(r.oid) || E';\n';
      elsif r.kind = 'v' then
        select format(E'CREATE VIEW %s%s AS\n%s\n', r.oid::regclass, coalesce(' WITH (' || array_to_string(c.reloptions, ', ') || ')', ''), pg_catalog.pg_get_viewdef(r.oid)) into s
          from pg_catalog.pg_class c where c.oid = r.oid;
        v := v || s;
      else
        select string_agg(format(E'  %I %s%s%s%s', a.attname, pg_catalog.format_type(a.atttypid, a.atttypmod),
                 case when a.attcollation <> 0 and a.attcollation <> t.typcollation then (select format(' COLLATE %I.%I', cn.nspname, co.collname) from pg_catalog.pg_collation co join pg_catalog.pg_namespace cn on cn.oid = co.collnamespace where co.oid = a.attcollation) else '' end,
                 case when a.attgenerated = 's' then format(' GENERATED ALWAYS AS (%s) STORED', (select pg_catalog.pg_get_expr(f.adbin, f.adrelid) from pg_catalog.pg_attrdef f where f.adrelid = a.attrelid and f.adnum = a.attnum))
                      when a.attidentity <> '' then format(' GENERATED %s AS IDENTITY%s', case a.attidentity when 'a' then 'ALWAYS' else 'BY DEFAULT' end,
                        (select format(' (SEQUENCE NAME %I.%I INCREMENT BY %s MINVALUE %s MAXVALUE %s START WITH %s CACHE %s%s)', sn.nspname, sc.relname, q.seqincrement, q.seqmin, q.seqmax, q.seqstart, q.seqcache, case when q.seqcycle then ' CYCLE' else '' end)
                         from pg_catalog.pg_depend d join pg_catalog.pg_class sc on sc.oid = d.objid and sc.relkind = 'S' join pg_catalog.pg_namespace sn on sn.oid = sc.relnamespace join pg_catalog.pg_sequence q on q.seqrelid = sc.oid
                         where d.classid = 'pg_catalog.pg_class'::regclass and d.refclassid = 'pg_catalog.pg_class'::regclass and d.refobjid = a.attrelid and d.refobjsubid = a.attnum and d.deptype = 'i'))
                      else '' end,
                 case when a.attnotnull then ' NOT NULL' else '' end), E',\n' order by a.attnum) into s
          from pg_catalog.pg_attribute a join pg_catalog.pg_type t on t.oid = a.atttypid where a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped;
        select v || format(E'CREATE %sTABLE %s (\n%s\n)%s;\n', case when c.relpersistence = 'u' then 'UNLOGGED ' else '' end, r.oid::regclass, coalesce(s, ''), coalesce(' WITH (' || array_to_string(c.reloptions, ', ') || ')', '')) into v
          from pg_catalog.pg_class c where c.oid = r.oid;
      end if;
    end loop;

    -- Column defaults, now that functions and counters exist.
    select v || coalesce(string_agg(format(E'ALTER TABLE %s ALTER COLUMN %I SET DEFAULT %s;\n', f.adrelid::regclass, a.attname, pg_catalog.pg_get_expr(f.adbin, f.adrelid)), '' order by f.adrelid::regclass::text collate "C", a.attnum), '') into v
      from pg_catalog.pg_attrdef f join pg_catalog.pg_attribute a on a.attrelid = f.adrelid and a.attnum = f.adnum join pg_catalog.pg_class c on c.oid = f.adrelid
      where a.attgenerated = '' and c.relkind in ('r', 'v') and c.relnamespace in (select backup_private.own_schemas()) and not backup_private.from_ext('pg_catalog.pg_class'::regclass, c.oid);
    select v || coalesce(string_agg(format(E'ALTER SEQUENCE %s OWNED BY %s.%I;\n', c.oid::regclass, d.refobjid::regclass, a.attname), '' order by c.oid::regclass::text collate "C"), '') into v
      from pg_catalog.pg_class c join pg_catalog.pg_depend d on d.classid = 'pg_catalog.pg_class'::regclass and d.objid = c.oid and d.refclassid = 'pg_catalog.pg_class'::regclass and d.deptype = 'a' and d.refobjsubid > 0
      join pg_catalog.pg_attribute a on a.attrelid = d.refobjid and a.attnum = d.refobjsubid
      where c.relkind = 'S' and c.relnamespace in (select backup_private.own_schemas());
    return v;
  end if;

  -- Part 2, after the rows: keys and checks, then indexes, then links between tables.
  select v || coalesce(string_agg(format(E'ALTER TABLE ONLY %s ADD CONSTRAINT %I %s;\n', c.conrelid::regclass, c.conname, pg_catalog.pg_get_constraintdef(c.oid)), ''
      order by array_position(array['p', 'u', 'x', 'c'], c.contype::text), c.conrelid::regclass::text collate "C", c.conname collate "C"), '') into v
    from pg_catalog.pg_constraint c where c.conrelid <> 0 and c.contype in ('p', 'u', 'x', 'c') and c.connamespace in (select backup_private.own_schemas());
  select v || coalesce(string_agg(pg_catalog.pg_get_indexdef(i.indexrelid) || E';\n', '' order by i.indexrelid::regclass::text collate "C"), '') into v
    from pg_catalog.pg_index i join pg_catalog.pg_class c on c.oid = i.indexrelid
    where c.relnamespace in (select backup_private.own_schemas()) and not exists (select 1 from pg_catalog.pg_constraint k where k.conindid = i.indexrelid and k.contype in ('p', 'u', 'x'))
      and not backup_private.from_ext('pg_catalog.pg_class'::regclass, i.indrelid);
  select v || coalesce(string_agg(format(E'ALTER TABLE ONLY %s ADD CONSTRAINT %I %s;\n', c.conrelid::regclass, c.conname, pg_catalog.pg_get_constraintdef(c.oid)), '' order by c.conrelid::regclass::text collate "C", c.conname collate "C"), '') into v
    from pg_catalog.pg_constraint c where c.contype = 'f' and c.connamespace in (select backup_private.own_schemas());
  select v || coalesce(string_agg(case c.relreplident when 'i' then (select format(E'ALTER TABLE ONLY %s REPLICA IDENTITY USING INDEX %I;\n', c.oid::regclass, ic.relname) from pg_catalog.pg_index i join pg_catalog.pg_class ic on ic.oid = i.indexrelid where i.indrelid = c.oid and i.indisreplident)
      else format(E'ALTER TABLE ONLY %s REPLICA IDENTITY %s;\n', c.oid::regclass, case c.relreplident when 'f' then 'FULL' else 'NOTHING' end) end, '' order by c.oid::regclass::text collate "C"), '') into v
    from pg_catalog.pg_class c where c.relkind = 'r' and c.relreplident <> 'd' and c.relnamespace in (select backup_private.own_schemas());

  -- Triggers on our tables, and ours on Supabase's tables (a new member's profile is made by one).
  select v || coalesce(string_agg(pg_catalog.pg_get_triggerdef(t.oid) || E';\n' || case when t.tgenabled = 'O' then '' else
      format(E'ALTER TABLE %s %s TRIGGER %I;\n', t.tgrelid::regclass, case t.tgenabled when 'D' then 'DISABLE' when 'R' then 'ENABLE REPLICA' else 'ENABLE ALWAYS' end, t.tgname) end, ''
      order by t.tgrelid::regclass::text collate "C", t.tgname collate "C"), '') into v
    from pg_catalog.pg_trigger t join pg_catalog.pg_proc p on p.oid = t.tgfoid
    where not t.tgisinternal and p.pronamespace in (select backup_private.own_schemas());

  -- Row rules: who may see and change what.
  select v || coalesce(string_agg(case when c.relrowsecurity then format(E'ALTER TABLE %s ENABLE ROW LEVEL SECURITY;\n', c.oid::regclass) else '' end
      || case when c.relforcerowsecurity then format(E'ALTER TABLE %s FORCE ROW LEVEL SECURITY;\n', c.oid::regclass) else '' end, '' order by c.oid::regclass::text collate "C"), '') into v
    from pg_catalog.pg_class c where c.relkind = 'r' and c.relnamespace in (select backup_private.own_schemas());
  select v || coalesce(string_agg(format(E'CREATE POLICY %I ON %s AS %s FOR %s TO %s%s%s;\n', p.polname, p.polrelid::regclass, case when p.polpermissive then 'PERMISSIVE' else 'RESTRICTIVE' end,
      case p.polcmd when 'r' then 'SELECT' when 'a' then 'INSERT' when 'w' then 'UPDATE' when 'd' then 'DELETE' else 'ALL' end,
      (select string_agg(case when x = 0 then 'PUBLIC' else quote_ident(pg_catalog.pg_get_userbyid(x)) end, ', ' order by o) from unnest(p.polroles) with ordinality u(x, o)),
      coalesce(' USING (' || pg_catalog.pg_get_expr(p.polqual, p.polrelid) || ')', ''), coalesce(' WITH CHECK (' || pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid) || ')', '')), ''
      order by p.polrelid::regclass::text collate "C", p.polname collate "C"), '') into v
    from pg_catalog.pg_policy p;

  -- Who may use each schema, table, column, counter and function.
  select v || coalesce(string_agg(backup_private.grants('SCHEMA ' || quote_ident(n.nspname), coalesce(n.nspacl, acldefault('n', n.nspowner)), n.nspowner), '' order by n.nspname), '') into v
    from pg_catalog.pg_namespace n where n.oid in (select backup_private.own_schemas());
  select v || coalesce(string_agg(backup_private.grants(case when c.relkind = 'S' then 'SEQUENCE ' else 'TABLE ' end || c.oid::regclass, coalesce(c.relacl, acldefault(case when c.relkind = 'S' then 's' else 'r' end::"char", c.relowner)), c.relowner), '' order by c.oid::regclass::text collate "C"), '') into v
    from pg_catalog.pg_class c where c.relkind in ('r', 'v', 'S') and c.relnamespace in (select backup_private.own_schemas()) and not backup_private.from_ext('pg_catalog.pg_class'::regclass, c.oid);
  select v || coalesce(string_agg(backup_private.grants('TABLE ' || c.oid::regclass, a.attacl, c.relowner, format(' (%I)', a.attname)), '' order by c.oid::regclass::text collate "C", a.attnum), '') into v
    from pg_catalog.pg_attribute a join pg_catalog.pg_class c on c.oid = a.attrelid where a.attacl is not null and not a.attisdropped and c.relnamespace in (select backup_private.own_schemas());
  select v || coalesce(string_agg(backup_private.grants(case when p.prokind = 'p' then 'PROCEDURE ' else 'FUNCTION ' end || p.oid::regprocedure, coalesce(p.proacl, acldefault('f', p.proowner)), p.proowner), '' order by p.oid::regprocedure::text collate "C"), '') into v
    from pg_catalog.pg_proc p where p.prokind in ('f', 'p', 'w') and p.pronamespace in (select backup_private.own_schemas()) and not backup_private.from_ext('pg_catalog.pg_proc'::regclass, p.oid);

  -- Notes left on things.
  select v || coalesce(string_agg(format(E'COMMENT ON %s IS %L;\n', x.what, x.description), '' order by x.what collate "C"), '') into v from (
    select case when d.objsubid > 0 then format('COLUMN %s.%I', c.oid::regclass, a.attname) else case c.relkind when 'v' then 'VIEW ' when 'S' then 'SEQUENCE ' when 'i' then 'INDEX ' else 'TABLE ' end || c.oid::regclass end as what, d.description
      from pg_catalog.pg_description d join pg_catalog.pg_class c on d.classoid = 'pg_catalog.pg_class'::regclass and c.oid = d.objoid left join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attnum = d.objsubid and d.objsubid > 0
      where c.relkind in ('r', 'v', 'S', 'i') and c.relnamespace in (select backup_private.own_schemas())
    union all
    select case when p.prokind = 'p' then 'PROCEDURE ' else 'FUNCTION ' end || p.oid::regprocedure, d.description
      from pg_catalog.pg_description d join pg_catalog.pg_proc p on d.classoid = 'pg_catalog.pg_proc'::regclass and p.oid = d.objoid
      where p.pronamespace in (select backup_private.own_schemas()) and not backup_private.from_ext('pg_catalog.pg_proc'::regclass, p.oid)
  ) x;

  -- Tables that send live updates.
  select v || coalesce(string_agg(format(E'ALTER PUBLICATION %I ADD TABLE ONLY %s%s%s;\n', p.pubname, r2.prrelid::regclass,
      coalesce((select ' (' || string_agg(quote_ident(a.attname), ', ' order by a.attnum) || ')' from pg_catalog.pg_attribute a where a.attrelid = r2.prrelid and a.attnum = any (r2.prattrs::int2[])), ''),
      coalesce(' WHERE (' || pg_catalog.pg_get_expr(r2.prqual, r2.prrelid) || ')', '')), '' order by p.pubname, r2.prrelid::regclass::text collate "C"), '') into v
    from pg_catalog.pg_publication_rel r2 join pg_catalog.pg_publication p on p.oid = r2.prpubid join pg_catalog.pg_class c on c.oid = r2.prrelid
    where c.relnamespace in (select backup_private.own_schemas());
  return v;
end $$;

-- Which tables' rows go in: all of ours, plus the sign-in accounts. Live sign-in tokens stay out.
create or replace function backup_private.data_tables() returns table (tbl regclass, cols text)
language sql stable set search_path = '' as $$
  select c.oid::regclass, (select string_agg(quote_ident(a.attname), ', ' order by a.attnum) from pg_catalog.pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.attgenerated = '')
  from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and not backup_private.from_ext('pg_catalog.pg_class'::regclass, c.oid)
    and (n.oid in (select backup_private.own_schemas())
      or (n.nspname = 'auth' and c.relname not in ('schema_migrations', 'instances', 'sessions', 'refresh_tokens', 'mfa_amr_claims', 'mfa_challenges', 'flow_state', 'one_time_tokens', 'saml_relay_states', 'oauth_client_states', 'oauth_authorizations', 'webauthn_challenges', 'audit_log_entries'))
      or (n.nspname = 'storage' and c.relname = 'buckets'))
  order by (n.nspname in ('auth', 'storage')) desc, c.oid::regclass::text collate "C";
$$;

-- One table's rows, in the same form pg_dump writes (COPY text).
create or replace function backup_private.dump_rows(p_tbl regclass) returns table (body text, n bigint)
language plpgsql stable set search_path = '' set timezone = 'UTC' set datestyle = 'ISO, MDY' set intervalstyle = 'postgres' set bytea_output = 'hex' set extra_float_digits = 1 as $$
declare v_expr text;
begin
  select string_agg(format($f$coalesce(replace(replace(replace(replace(%1$I::text, '\', '\\'), E'\t', '\t'), E'\n', '\n'), E'\r', '\r'), '\N')$f$, a.attname), $s$ || E'\t' || $s$ order by a.attnum) into v_expr
    from pg_catalog.pg_attribute a where a.attrelid = p_tbl and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';
  if v_expr is null then return query select ''::text, 0::bigint; return; end if;
  return query execute format($q$select coalesce(string_agg(%s, E'\n' order by t.ctid) || E'\n', ''), count(*) from only %s t$q$, v_expr, p_tbl);
end $$;

-- Things this writer does not know how to copy. Always empty today; if one appears, the admin page says so.
create or replace function backup_private.not_covered() returns text[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(x.t order by x.t), '{}') from (
    select 'table kind: ' || c.oid::regclass as t from pg_catalog.pg_class c where c.relkind in ('m', 'p', 'f') and c.relnamespace in (select backup_private.own_schemas())
    union all select 'inherited table: ' || i.inhrelid::regclass from pg_catalog.pg_inherits i join pg_catalog.pg_class c on c.oid = i.inhrelid where c.relkind = 'r' and c.relnamespace in (select backup_private.own_schemas())
    union all select 'function kind: ' || p.oid::regprocedure from pg_catalog.pg_proc p where p.prokind = 'a' and p.pronamespace in (select backup_private.own_schemas()) and not backup_private.from_ext('pg_catalog.pg_proc'::regclass, p.oid)
    union all select 'type: ' || t.oid::regtype from pg_catalog.pg_type t where t.typtype in ('r', 'b') and t.typcategory <> 'A' and t.typnamespace in (select backup_private.own_schemas()) and not backup_private.from_ext('pg_catalog.pg_type'::regclass, t.oid)
    union all select 'operator: ' || o.oid::regoperator from pg_catalog.pg_operator o where o.oprnamespace in (select backup_private.own_schemas()) and not backup_private.from_ext('pg_catalog.pg_operator'::regclass, o.oid)
    union all select 'rewrite rule: ' || r.rulename from pg_catalog.pg_rewrite r join pg_catalog.pg_class c on c.oid = r.ev_class where c.relkind = 'r' and c.relnamespace in (select backup_private.own_schemas())
    union all select 'statistics: ' || s.stxname from pg_catalog.pg_statistic_ext s where s.stxnamespace in (select backup_private.own_schemas())
    union all select 'owner: ' || c.oid::regclass from pg_catalog.pg_class c where c.relkind in ('r', 'v', 'S') and c.relowner <> 'postgres'::regrole and c.relnamespace in (select backup_private.own_schemas()) and not backup_private.from_ext('pg_catalog.pg_class'::regclass, c.oid)
    union all select 'function owner: ' || p.oid::regprocedure from pg_catalog.pg_proc p where p.proowner <> 'postgres'::regrole and p.pronamespace in (select backup_private.own_schemas()) and not backup_private.from_ext('pg_catalog.pg_proc'::regclass, p.oid)
    union all select 'server-wide trigger: ' || e.evtname from pg_catalog.pg_event_trigger e join pg_catalog.pg_proc p on p.oid = e.evtfoid where p.pronamespace in (select backup_private.own_schemas())
    union all select 'extension: ' || e.extname from pg_catalog.pg_extension e where e.extname in ('pg_net', 'pg_cron')
    union all select 'files kept in Supabase storage' where exists (select 1 from storage.objects)
    union all select 'secrets kept in Supabase vault' where exists (select 1 from vault.secrets)
  ) x;
$$;

-- The whole copy as SQL text. The same rows and rules always give the same text below the top line.
create or replace function backup_private.dump() returns text
language plpgsql stable set search_path = '' as $$
declare v_parts text[] := '{}'; r record; b record; v_seq text;
begin
  v_parts := v_parts || format(E'-- ONUS copy, %s UTC\n', to_char(now() at time zone 'UTC', 'YYYY-MM-DD HH24:MI'))
    || E'\\set ON_ERROR_STOP on\nSET client_encoding = ''UTF8'';\nSET standard_conforming_strings = on;\nSET check_function_bodies = false;\nSET client_min_messages = warning;\nSET row_security = off;\nSET session_replication_role = replica;\nSELECT pg_catalog.set_config(''search_path'', '''', false);\n'::text;
  v_parts := v_parts || backup_private.dump_schema(1);
  for r in select t.tbl, t.cols from backup_private.data_tables() t loop
    select x.body, x.n into b from backup_private.dump_rows(r.tbl) x;
    if b.n > 0 then
      v_parts := v_parts || format(E'\n-- %s: %s rows\nCOPY %s (%s) FROM stdin;\n', r.tbl, b.n, r.tbl, r.cols) || b.body || E'\\.\n'::text;
    end if;
  end loop;
  select string_agg(format(E'SELECT pg_catalog.setval(%L, %s, %s);\n', c.oid::regclass::text, coalesce(s.last_value, s.start_value), (s.last_value is not null)::text), '' order by c.oid::regclass::text collate "C") into v_seq
    from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace join pg_catalog.pg_sequences s on s.schemaname = n.nspname and s.sequencename = c.relname
    where c.relkind = 'S' and n.oid in (select backup_private.own_schemas());
  v_parts := v_parts || coalesce(v_seq, '') || backup_private.dump_schema(2) || E'SET session_replication_role = origin;\n-- ONUS copy ends here\n'::text;
  return array_to_string(v_parts, '');
end $$;

create or replace function backup_private.secret_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(char_length(p_secret) between 24 and 512
    and (select s.secret_hash from backup_private.settings s where s.id) = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex'), false);
$$;

-- The timer asks for tonight's copy. It gets locked bytes, or nothing.
create or replace function public.backup_copy(p_secret text) returns bytea
language plpgsql volatile security definer set search_path = '' set statement_timeout = '110s' as $$
declare v_key text;
begin
  if not backup_private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select s.public_key into v_key from backup_private.settings s where s.id;
  if v_key is null then raise exception 'No key yet: the owner has not made one' using errcode = '55000'; end if;
  return extensions.pgp_pub_encrypt_bytea(convert_to(backup_private.dump(), 'UTF8'), extensions.dearmor(v_key), 'cipher-algo=aes256, compress-algo=2, compress-level=6');
end $$;

-- What the timer needs to know before it starts.
create or replace function public.backup_plan(p_secret text) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not backup_private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return (select json_build_object('ready', s.public_key is not null, 'last_copy_at', s.last_copy_at, 'keep_days', s.keep_days, 'not_covered', to_json(backup_private.not_covered()))
          from backup_private.settings s where s.id);
end $$;

-- The timer says how it went.
create or replace function public.backup_report(p_secret text, p_ok boolean, p_detail jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not backup_private.secret_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if pg_column_size(p_detail) > 8000 then p_detail := jsonb_build_object('error', 'The note was too long'); end if;
  insert into backup_private.runs (ok, detail) values (coalesce(p_ok, false), coalesce(p_detail, '{}'::jsonb));
  if p_ok and p_detail ? 'copy' then update backup_private.settings set last_copy_at = now() where id; end if;
  delete from backup_private.runs where at < now() - interval '90 days';
end $$;

-- What the admin Health page shows.
create or replace function public.admin_backups() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_need('health');
  return (select json_build_object(
    'on', s.secret_hash is not null and s.public_key is not null,
    'last_copy_at', s.last_copy_at,
    'keep_days', s.keep_days,
    'last_run', (select json_build_object('at', r.at, 'ok', r.ok, 'detail', r.detail) from backup_private.runs r order by r.id desc limit 1),
    'files', (select json_build_object('at', r.at, 'detail', r.detail -> 'files') from backup_private.runs r where r.detail ? 'files' order by r.id desc limit 1),
    'last_copy', (select json_build_object('at', r.at, 'detail', r.detail) from backup_private.runs r where r.ok and r.detail ? 'copy' order by r.id desc limit 1))
    from backup_private.settings s where s.id);
end $$;

revoke all on all functions in schema backup_private from public, anon, authenticated;
revoke all on function public.backup_copy(text) from public, authenticated, service_role;
revoke all on function public.backup_plan(text) from public, authenticated, service_role;
revoke all on function public.backup_report(text, boolean, jsonb) from public, authenticated, service_role;
revoke all on function public.admin_backups() from public, anon;
grant execute on function public.backup_copy(text) to anon;
grant execute on function public.backup_plan(text) to anon;
grant execute on function public.backup_report(text, boolean, jsonb) to anon;
grant execute on function public.admin_backups() to authenticated;
