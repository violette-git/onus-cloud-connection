#!/usr/bin/env bash
# Checks supabase/migrations/20261226220000_onus_trending_score.sql 20261230060000_onus_trending_charts.sql 20261230120000_onus_trending_moves.sql and 20261230150000_onus_trending_nuance.sql on a throwaway local PostgreSQL 16 cluster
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
MORE=20261230060000_onus_trending_charts.sql
MOVES=20261230120000_onus_trending_moves.sql
NUANCE=20261230150000_onus_trending_nuance.sql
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
cp "$M/$MIG" "$M/$MORE" "$M/$MOVES" "$M/$NUANCE" "$ROOT"/supabase/tests/trending_{score,charts,moves,nuance}_{test,undo}.sql "$DIR/"
chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -o /dev/null -f "$DIR/before.sql"
SNAP="select md5(string_agg(x, '|' order by x)) from (select oid::regprocedure::text || pg_get_functiondef(oid) as x from pg_proc where pronamespace::regnamespace::text in ('public', 'trending_private') and prokind = 'f'
  union all select nspname from pg_namespace where nspname !~ '^pg_' union all select relname from pg_class where relnamespace = 'public'::regnamespace) q"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
"${PSQL[@]}" -1 -f "$DIR/$MIG" 2>/dev/null
"${PSQL[@]}" -1 -f "$DIR/$MIG" 2>/dev/null
MIDDLE="$("${PSQL[@]}" -Atc "$SNAP")"
"${PSQL[@]}" -1 -f "$DIR/$MORE" 2>/dev/null
"${PSQL[@]}" -1 -f "$DIR/$MORE" 2>/dev/null
THIRD="$("${PSQL[@]}" -Atc "$SNAP")"
"${PSQL[@]}" -1 -f "$DIR/$MOVES" 2>/dev/null
"${PSQL[@]}" -1 -f "$DIR/$MOVES" 2>/dev/null
# The site's own connection refuses a delete or update without a where, inside functions too.
grep -nEi '^ *(delete from|update) [^;]*;' "$DIR/$MORE" "$DIR/$MOVES" "$DIR/$NUANCE" | grep -vi ' where ' && { echo 'a delete or update has no where'; exit 1; }
for T in score charts moves; do "${PSQL[@]}" -o /dev/null -f "$DIR/trending_${T}_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'; done
# Part 4 changes what some votes are worth, so it goes in after the checks of the parts before it.
FOURTH="$("${PSQL[@]}" -Atc "$SNAP")"
"${PSQL[@]}" -1 -f "$DIR/$NUANCE" 2>/dev/null
"${PSQL[@]}" -1 -f "$DIR/$NUANCE" 2>/dev/null
"${PSQL[@]}" -o /dev/null -f "$DIR/trending_nuance_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
"${PSQL[@]}" -f "$DIR/trending_nuance_undo.sql" >/dev/null 2>&1
[ "$FOURTH" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo of the nuance puts the third part back' || { echo 'the undo of the nuance left something different'; exit 1; }
"${PSQL[@]}" -f "$DIR/trending_moves_undo.sql" >/dev/null 2>&1
[ "$THIRD" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo of the arrows puts the second part back' || { echo 'the undo of the arrows left something different'; exit 1; }
"${PSQL[@]}" -f "$DIR/trending_charts_undo.sql" >/dev/null 2>&1
[ "$MIDDLE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the charts undo puts the first part back' || { echo 'the charts undo left something different'; exit 1; }
"${PSQL[@]}" -f "$DIR/trending_score_undo.sql" 2>/dev/null
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo puts everything back' || { echo 'the undo left something different'; exit 1; }
echo 'trending database checks passed'
