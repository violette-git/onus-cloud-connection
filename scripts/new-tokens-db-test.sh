#!/usr/bin/env bash
# Checks supabase/migrations/20261231190000_onus_tokens.sql and its undo on a throwaway local PostgreSQL 16 cluster, never the live database.
#   bash scripts/new-tokens-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
eval "$(sed -n '/^BIN=/,/^PSQL=/p' "$ROOT/scripts/trending-score-db-test.sh" | sed 's/55457/55481/')"
cp "$ROOT/supabase/migrations/20261231190000_onus_tokens.sql" "$ROOT"/supabase/tests/tokens_{stub,test,undo}.sql "$DIR/"; chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -f "$DIR/tokens_stub.sql"
SNAP="select count(*) from pg_class where relnamespace = 'public'::regnamespace union all select count(*) from pg_proc where pronamespace = 'public'::regnamespace union all select count(*) from pg_namespace where nspname !~ '^pg_' union all select count(*) from pg_trigger where not tgisinternal"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
for _ in 1 2; do "${PSQL[@]}" -1 -f "$DIR/20261231190000_onus_tokens.sql" 2>/dev/null; done
"${PSQL[@]}" -o /dev/null -f "$DIR/tokens_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
"${PSQL[@]}" -1 -f "$DIR/tokens_undo.sql" 2>/dev/null
AFTER="$("${PSQL[@]}" -Atc "$SNAP")"
[ "$BEFORE" = "$AFTER" ] && echo '  ok: the undo puts everything back' || { echo "the undo left something: $BEFORE / $AFTER"; exit 1; }
echo 'tokens: database checks passed'
