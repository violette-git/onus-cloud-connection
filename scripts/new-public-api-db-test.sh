#!/usr/bin/env bash
# Checks supabase/migrations/20261227180000_onus_public_api.sql, 20261227190000_onus_public_reads.sql and their undo files on a
# throwaway local PostgreSQL 16 cluster, never the live database.
#   bash scripts/new-public-api-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-public-api-pg.XXXXXX)"
PORT="${PG_PORT:-55469}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses='' -c fsync=off" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
S="$ROOT/supabase"
API="$S/migrations/20261227180000_onus_public_api.sql"; READS="$S/migrations/20261227190000_onus_public_reads.sql"
cp "$API" "$READS" "$S"/tests/public_api_{stub,test,undo}.sql "$S"/tests/public_reads_{test,undo}.sql "$DIR/"
# The admin rights and the app's song lists come from their own migrations.
for f in 'admin_caps_for' 'admin_role_of' 'admin_role()' 'admin_can' 'admin_need' 'admin_log'; do
  sed -n "/^create or replace function public.$f/,/^\(end \)\{0,1\}\\$\\$;/p" "$S/migrations/20261221200000_onus_admin_console.sql"
done > "$DIR/admin.sql"
sed -n '/^create or replace function public.car_song_item/,/^\$\$;/p' "$S/migrations/20261218120000_onus_song_files.sql" > "$DIR/car.sql"
sed -n '/^create or replace function public.car_songs/,/^end \$\$;/p' "$S/tests/public_reads_undo.sql" >> "$DIR/car.sql"
echo 'revoke all on function public.car_songs(text, text, integer) from public;' >> "$DIR/car.sql"
chmod a+r "$DIR"/*.sql
for f in public_api_stub admin car; do "${PSQL[@]}" -f "$DIR/$f.sql"; done
SNAP="select md5(string_agg(x, '|' order by x)) from (select oid::regprocedure::text || pg_get_functiondef(oid) || coalesce(proacl::text, '') x from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f'
  union all select table_name || column_name || data_type || coalesce(column_default, '') from information_schema.columns where table_schema = 'public'
  union all select grantee || table_name || column_name || privilege_type from information_schema.column_privileges where table_schema = 'public' and grantee in ('anon', 'authenticated')
  union all select tablename || policyname || roles::text || coalesce(qual, '') from pg_policies where schemaname = 'public') q"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
for _ in 1 2; do "${PSQL[@]}" -1 -f "$DIR/$(basename "$API")" 2>&1 | grep -v skipping || true; done
"${PSQL[@]}" -o /dev/null -f "$DIR/public_api_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
# The same questions through the worker's own code, each answer held against public/developers/openapi.json.
KEY="$("${PSQL[@]}" -Atc "select key from t.keys where who = 'dev2'")"
"${PSQL[@]}" -c "delete from public.api_usage where true"
PUBLIC_API_KEY="$KEY" PUBLIC_API_PSQL="$(printf '%s\n' "${PSQL[@]}" | node -e 'console.log(JSON.stringify(require("fs").readFileSync(0, "utf8").trim().split("\n")))')" \
  node --experimental-strip-types --no-warnings --test --test-name-pattern "a real database" "$ROOT/scripts/public-api-test.mjs" > "$DIR/node.txt" 2>&1 || { cat "$DIR/node.txt"; exit 1; }
grep -Eq '^(#|ℹ) pass 1$' "$DIR/node.txt" && echo '  ok: through the worker, every path answers as openapi.json says' || { cat "$DIR/node.txt"; exit 1; }
# Two hundred calls at the same moment with one key: exactly its limit gets through, and nothing waits forever.
"${PSQL[@]}" -c "delete from public.api_usage where true; update public.api_settings set per_key_daily = 100, per_key_minute = 600 where id"
printf "select public.public_api('%s', 'songs', '{}') ->> 'status';\n" "$KEY" > "$DIR/one.sql"
for _ in $(seq 1 10); do (for _ in $(seq 1 20); do cat "$DIR/one.sql"; done | "${PSQL[@]}" -At > "$(mktemp "$DIR/out.XXXXXX")") & done; wait
OK="$(cat "$DIR"/out.* | grep -c '^200$')"; NO="$(cat "$DIR"/out.* | grep -c '^429$')"
[ "$OK $NO" = "100 100" ] && echo '  ok: 200 calls at once with room for 100: 100 answered, 100 refused' || { echo "FAILED: at once, $OK answered and $NO refused"; exit 1; }
for _ in 1 2; do "${PSQL[@]}" -1 -f "$DIR/$(basename "$READS")" 2>&1 | grep -v skipping || true; done
"${PSQL[@]}" -o /dev/null -f "$DIR/public_reads_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
"${PSQL[@]}" -c "drop schema t cascade" 2>/dev/null
"${PSQL[@]}" -1 -f "$DIR/public_reads_undo.sql" 2>&1 | grep -v skipping || true
"${PSQL[@]}" -1 -f "$DIR/public_api_undo.sql" 2>&1 | grep -v skipping || true
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo files put everything back' || { echo 'FAILED: the undo left something'; exit 1; }
echo 'public API: database checks passed'
