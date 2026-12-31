#!/usr/bin/env bash
# Checks supabase/migrations/20261231070000_onus_kids.sql and its undo on a throwaway local PostgreSQL 16 cluster, never the live database.
#   bash scripts/new-kids-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
eval "$(sed -n '/^BIN=/,/^PSQL=/p' "$ROOT/scripts/trending-score-db-test.sh" | sed 's/55457/55481/')"
cp "$ROOT/supabase/migrations/20261231070000_onus_kids.sql" "$ROOT"/supabase/tests/kids_{stub,test,undo}.sql "$DIR/"; chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -f "$DIR/kids_stub.sql"
SNAP="select count(*) from pg_class where relnamespace = 'public'::regnamespace union all select count(*) from pg_proc where pronamespace = 'public'::regnamespace union all select count(*) from public.feature_flags"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
for _ in 1 2; do "${PSQL[@]}" -1 -o /dev/null -f "$DIR/20261231070000_onus_kids.sql" 2>/dev/null; done
"${PSQL[@]}" -o /dev/null -f "$DIR/kids_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
"${PSQL[@]}" -1 -f "$DIR/kids_undo.sql"
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] && echo '  ok: the undo puts everything back' || { echo 'the undo left something'; exit 1; }
echo 'kids: database checks passed'
