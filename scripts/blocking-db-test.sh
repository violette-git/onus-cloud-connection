#!/usr/bin/env bash
# Checks supabase/migrations/20261226210000_onus_blocking.sql on a throwaway local PostgreSQL 16 cluster (never the
# live database): what each person sees and can send before a block, during it and after, twice over, and the undo.
#   bash scripts/blocking-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-blocking-pg.XXXXXX)"
PORT="${PG_PORT:-55443}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
MIG=20261222050000_onus_social_posts.sql
MIG=20261226210000_onus_blocking.sql
cp "$ROOT/supabase/migrations/$MIG" "$ROOT"/supabase/tests/blocking_{stub,test,undo}.sql "$DIR/"
chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -f "$DIR/blocking_stub.sql"
"${PSQL[@]}" -f "$DIR/$MIG"
"${PSQL[@]}" -f "$DIR/$MIG"
"${PSQL[@]}" -o /dev/null -f "$DIR/blocking_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
"${PSQL[@]}" -f "$DIR/blocking_undo.sql"
LEFT=$("${PSQL[@]}" -At -c "select (select count(*) from pg_policies where policyname = 'blocked hidden') + (select count(*) from pg_proc where proname in ('my_blocks','messages_refuse_blocked','notifications_skip_blocked'))")
[ "$LEFT" = 0 ] && echo '  ok: the undo takes everything out' || { echo "undo left $LEFT"; exit 1; }
echo 'blocking database checks passed'
