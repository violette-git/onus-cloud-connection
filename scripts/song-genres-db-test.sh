#!/usr/bin/env bash
# Checks the admin song genres migration on a throwaway local PostgreSQL 16 cluster (never the live database).
#   bash scripts/song-genres-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-genres-pg.XXXXXX)"
PORT="${PG_PORT:-55437}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$ROOT/supabase/tests/radio_stub.sql"
"${PSQL[@]}" -f "$ROOT/supabase/tests/song_genres_stub.sql"
"${PSQL[@]}" -f "$ROOT/supabase/migrations/20261222130000_onus_admin_song_labels.sql"
"${PSQL[@]}" -f "$ROOT/supabase/migrations/20261224010000_onus_admin_song_genres.sql"
"${PSQL[@]}" -f "$ROOT/supabase/tests/song_genres_test.sql"
