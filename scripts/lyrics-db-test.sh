#!/usr/bin/env bash
# Checks the song lyrics migration on a throwaway local PostgreSQL 16 cluster (never the live database).
#   bash scripts/lyrics-db-test.sh
# Needs the postgresql-16 server binaries. Runs the cluster as the postgres user on port 55433 and removes it after.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-lyrics-pg.XXXXXX)"
PORT="${PG_PORT:-55433}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
cp "$ROOT/supabase/tests/radio_stub.sql" "$ROOT/supabase/migrations/20261217210000_onus_radio.sql" "$ROOT/supabase/migrations/20261219180000_onus_song_lyrics.sql" "$ROOT/supabase/tests/lyrics_test.sql" "$DIR/"
chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -f "$DIR/radio_stub.sql"
"${PSQL[@]}" -f "$DIR/20261217210000_onus_radio.sql"
"${PSQL[@]}" -f "$DIR/20261219180000_onus_song_lyrics.sql"
"${PSQL[@]}" -f "$DIR/lyrics_test.sql"
