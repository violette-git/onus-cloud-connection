#!/usr/bin/env bash
# Checks the song files migration on a throwaway local PostgreSQL 16 cluster (never the live database):
# first the Late Night Radio checks again with every radio migration applied, then the song file checks,
# then the song file checks again with the standing rights migration applied (same behaviour for everyone
# who is not an admin), then the standing rights checks.
#   bash scripts/song-files-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-songfiles-pg.XXXXXX)"
PORT="${PG_PORT:-55433}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
M="$ROOT/supabase/migrations"
T="$ROOT/supabase/tests"
cp "$T/radio_stub.sql" "$T/song_files_stub.sql" "$T/radio_test.sql" "$T/song_files_test.sql" "$T/standing_rights_stub.sql" "$T/standing_rights_test.sql" \
   "$M/20261217210000_onus_radio.sql" "$M/20261217221500_onus_radio_replan.sql" "$M/20261218120000_onus_song_files.sql" "$M/20261218121000_onus_song_files_allowance_invoker.sql" "$M/20261221110000_onus_standing_rights.sql" "$DIR/"
chmod a+r "$DIR"/*.sql
for db in radio files files2 standing; do
  psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -q -c "create database $db" >/dev/null
  PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d "$db" -X -v ON_ERROR_STOP=1 -q)
  if [ "$db" = radio ]; then
    "${PSQL[@]}" -c "do \$\$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; create role authenticated nologin; end if; end \$\$" >/dev/null
    sed '/^create role/d' "$DIR/radio_stub.sql" > "$DIR/stub_noroles.sql"
  fi
  "${PSQL[@]}" -f "$DIR/stub_noroles.sql"
  "${PSQL[@]}" -f "$DIR/song_files_stub.sql"
  "${PSQL[@]}" -f "$DIR/20261217210000_onus_radio.sql"
  "${PSQL[@]}" -f "$DIR/20261217221500_onus_radio_replan.sql"
  "${PSQL[@]}" -f "$DIR/20261218120000_onus_song_files.sql"
  "${PSQL[@]}" -f "$DIR/20261218121000_onus_song_files_allowance_invoker.sql"
  if [ "$db" = files2 ] || [ "$db" = standing ]; then
    "${PSQL[@]}" -f "$DIR/standing_rights_stub.sql"
    "${PSQL[@]}" -f "$DIR/20261221110000_onus_standing_rights.sql"
  fi
  if [ "$db" = radio ]; then
    echo '== Late Night Radio checks with the song files migration applied'
    "${PSQL[@]}" -f "$DIR/radio_test.sql"
  elif [ "$db" = files ]; then
    echo '== song file checks'
    "${PSQL[@]}" -f "$DIR/song_files_test.sql"
  elif [ "$db" = files2 ]; then
    echo '== song file checks again, with the standing rights migration applied'
    "${PSQL[@]}" -f "$DIR/song_files_test.sql"
  else
    echo '== standing rights and admin limit checks'
    "${PSQL[@]}" -f "$DIR/standing_rights_test.sql"
  fi
done
