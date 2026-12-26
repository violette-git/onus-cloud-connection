#!/usr/bin/env bash
# Checks supabase/migrations/20261226220000_onus_trending_score.sql on a throwaway local PostgreSQL 16 cluster
# (never the live database): what every signal is worth, the fairness rules, what stays private, and the undo.
#   bash scripts/trending-score-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d /tmp/onus-trending-pg.XXXXXX)"
PORT="${PG_PORT:-55457}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="runuser -u postgres --"; chown postgres "$DIR"; fi
cleanup() { $RUN "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUN "$BIN/initdb" -D "$DIR/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
$RUN "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses='' -c fsync=off" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -X -v ON_ERROR_STOP=1 -q)
M="$ROOT/supabase/migrations"
MIG=20261226220000_onus_trending_score.sql
# cut <file> <first line contains> <stop before the line that contains>
cut_sql() {
  awk -v a="$2" -v b="$3" '!on && index($0, a) { on = 1 } on && index($0, b) { done = 1; exit } on { print } END { if (!on || !done) exit 3 }' "$1" \
    || { echo "marker not found in $(basename "$1"): $2 / $3" >&2; exit 1; }
}
{
  cat "$ROOT/supabase/tests/trending_score_stub.sql"
  cut_sql "$M/20261219210000_onus_song_conversations.sql" 'create or replace view public.song_conversation_stats' '-- 6. Trending'
  cut_sql "$M/20261219210000_onus_song_conversations.sql" 'create or replace function public.hot_songs' '-- 7. Live updates'
} > "$DIR/before.sql"
cp "$M/$MIG" "$ROOT"/supabase/tests/trending_score_{test,undo}.sql "$DIR/"
chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -o /dev/null -f "$DIR/before.sql"
SNAP="select md5(string_agg(x, '|' order by x)) from (select oid::regprocedure::text || pg_get_functiondef(oid) as x from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f'
  union all select nspname from pg_namespace where nspname !~ '^pg_' union all select relname from pg_class where relnamespace = 'public'::regnamespace) q"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
"${PSQL[@]}" -1 -f "$DIR/$MIG" 2>/dev/null
"${PSQL[@]}" -1 -f "$DIR/$MIG" 2>/dev/null
"${PSQL[@]}" -o /dev/null -f "$DIR/trending_score_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
"${PSQL[@]}" -f "$DIR/trending_score_undo.sql" 2>/dev/null
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo puts everything back' || { echo 'the undo left something different'; exit 1; }
echo 'trending score database checks passed'
