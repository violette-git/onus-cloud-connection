#!/usr/bin/env bash
# Checks supabase/migrations/20261230180000_onus_my_onus.sql and its undo on a throwaway local PostgreSQL 16 cluster, never the live database.
#   bash scripts/new-my-onus-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
eval "$(sed -n '/^BIN=/,/^PSQL=/p' "$ROOT/scripts/trending-score-db-test.sh" | sed 's/55457/55475/')"
cp "$ROOT/supabase/migrations/20261230180000_onus_my_onus.sql" "$ROOT"/supabase/tests/my_onus_{test,undo}.sql "$DIR/"; chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -c "create role anon nologin; create role authenticated nologin; create schema auth; grant usage on schema auth, public to anon, authenticated;
  create function auth.uid() returns uuid language sql stable as \$\$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid \$\$;"
"${PSQL[@]}" -c "create table public.profiles (id uuid primary key default gen_random_uuid()); insert into public.profiles default values; insert into public.profiles default values;
  create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null, kind text not null);"
SNAP="select count(*) from pg_class where relnamespace = 'public'::regnamespace union all select count(*) from pg_proc where pronamespace = 'public'::regnamespace union all select count(*) from pg_trigger where not tgisinternal"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
for _ in 1 2; do "${PSQL[@]}" -1 -f "$DIR/20261230180000_onus_my_onus.sql" 2>/dev/null; done
"${PSQL[@]}" -o /dev/null -f "$DIR/my_onus_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
"${PSQL[@]}" -1 -f "$DIR/my_onus_undo.sql"
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo puts everything back' || { echo 'the undo left something'; exit 1; }
echo 'my onus: database checks passed'
