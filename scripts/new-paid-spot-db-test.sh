#!/usr/bin/env bash
# Checks supabase/migrations/20261230200000_onus_paid_spot.sql and its undo on a throwaway local PostgreSQL 16 cluster, never the live database.
#   bash scripts/new-paid-spot-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
eval "$(sed -n '/^BIN=/,/^PSQL=/p' "$ROOT/scripts/trending-score-db-test.sh" | sed 's/55457/55476/')"
cp "$ROOT/supabase/migrations/20261230200000_onus_paid_spot.sql" "$ROOT"/supabase/tests/paid_spot_{test,undo}.sql "$DIR/"; chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -c "create role anon nologin; create role authenticated nologin; grant usage on schema public to anon, authenticated;
  create table public.feature_flags (key text primary key, enabled boolean not null default true, label text, description text);
  create table public.logged (action text);
  create function public.admin_need(p_cap text) returns void language plpgsql stable as \$\$ begin if coalesce(current_setting('test.owner', true), '') <> 'yes' or p_cap <> 'flags' then raise exception 'Only ONUS admins can see this'; end if; end \$\$;
  create function public.admin_log(p_action text, p_type text, p_id text, p_detail jsonb) returns void language sql security definer as \$\$ insert into public.logged values (p_action) \$\$;"
SNAP="select count(*) from pg_class where relnamespace = 'public'::regnamespace union all select count(*) from pg_proc where pronamespace = 'public'::regnamespace union all select count(*) from public.feature_flags"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
for _ in 1 2; do "${PSQL[@]}" -1 -f "$DIR/20261230200000_onus_paid_spot.sql" 2>/dev/null; done
"${PSQL[@]}" -o /dev/null -f "$DIR/paid_spot_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
"${PSQL[@]}" -1 -f "$DIR/paid_spot_undo.sql"
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo puts everything back' || { echo 'the undo left something'; exit 1; }
echo 'paid spot: database checks passed'
