#!/usr/bin/env bash
# Checks the launch posts migration (supabase/migrations/20261222050000_onus_social_posts.sql) on a throwaway
# local PostgreSQL 16 cluster (never the live database): seed, owner-only RLS, column limits, audit log,
# the timer secret, claims that stop double posts, and running the migration twice.
#   bash scripts/social-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-social-pg.XXXXXX)"
PORT="${PG_PORT:-55437}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
MIG=20261222050000_onus_social_posts.sql
cp "$ROOT/supabase/tests/social_stub.sql" "$ROOT/supabase/migrations/$MIG" "$ROOT/supabase/tests/social_test.sql" "$DIR/"
chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -f "$DIR/social_stub.sql"
"${PSQL[@]}" -f "$DIR/$MIG" 2>/dev/null
"${PSQL[@]}" -o /dev/null -f "$DIR/social_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
echo '5. running the migration again keeps the edits'
"${PSQL[@]}" -f "$DIR/$MIG" 2>/dev/null
"${PSQL[@]}" -At -c "select count(*) = 24 and bool_or(status = 'posted') from public.social_posts" | grep -qx t
"${PSQL[@]}" -At -c "select body from public.social_posts where id = 'bsky-launch'" | grep -qx 'Edited by the owner. onus.social'
echo '  ok: 24 rows, edits and statuses kept'
echo 'social posts database checks passed'
