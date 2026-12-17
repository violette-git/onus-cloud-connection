#!/usr/bin/env bash
# Checks the Late Night Radio migration on a throwaway local PostgreSQL 16 cluster (never the live database).
#   bash scripts/radio-db-test.sh
# Needs the postgresql-16 server binaries. Runs the cluster as the postgres user on port 55432 and removes it after.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-radio-pg.XXXXXX)"
PORT="${PG_PORT:-55432}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
cp "$ROOT/supabase/tests/radio_stub.sql" "$ROOT/supabase/migrations/20261217210000_onus_radio.sql" "$ROOT/supabase/tests/radio_test.sql" "$DIR/"
chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -f "$DIR/radio_stub.sql"
"${PSQL[@]}" -f "$DIR/20261217210000_onus_radio.sql"
"${PSQL[@]}" -f "$DIR/radio_test.sql"

echo '10. concurrent callers on an empty schedule get the same plan'
for round in 1 2 3 4 5 6 7 8; do
  "${PSQL[@]}" -c "delete from public.radio_plays"
  for n in 1 2 3 4; do
    "${PSQL[@]}" -At -c "set role anon; select jsonb_path_query_array(public.radio_now()->'items', '\$[*].id')" > "$DIR/c$n.out" &
  done
  wait
  for n in 2 3 4; do
    if ! cmp -s "$DIR/c1.out" "$DIR/c$n.out"; then echo "round $round: caller $n disagrees"; cat "$DIR"/c*.out; exit 1; fi
  done
  test "$(cat "$DIR/c1.out")" != "[]" || { echo "empty plan"; exit 1; }
  count=$("${PSQL[@]}" -At -c "select count(*) from public.radio_plays where starts_at >= now() - interval '1 minute'")
  test "$count" -le 40 || { echo "round $round: schedule extended more than once ($count rows)"; exit 1; }
  overl=$("${PSQL[@]}" -At -c "select count(*) from (select ends_at, lead(starts_at) over (order by starts_at) n from public.radio_plays) x where n is not null and n <> ends_at")
  test "$overl" = "0" || { echo "round $round: overlapping plans"; exit 1; }
done
echo 'concurrency checks passed'
