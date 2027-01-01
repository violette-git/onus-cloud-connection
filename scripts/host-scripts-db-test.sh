#!/usr/bin/env bash
# Checks the hosts' own lines (radio_host_scripts) and their undo on a throwaway local PostgreSQL 16 cluster.
#   bash scripts/host-scripts-db-test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# The same database as the hosts check, up to and including the hosts migration.
eval "$(sed -n '/^eval /,/^SNAP=/p' "$ROOT/scripts/radio-hosts-db-test.sh" | sed '/^SNAP=/d; s/55452/55471/')"
NEW="$M/20270101090000_onus_host_scripts.sql"
cp "$NEW" "$T/host_scripts_test.sql" "$T/host_scripts_undo.sql" "$DIR/"; chmod a+r "$DIR"/*.sql
"${PSQL[@]}" -1 -f "$DIR/$(basename "$HOSTS")" >/dev/null 2>&1
"${PSQL[@]}" -c "alter table public.radio_plays add column booking_id uuid, add column shout_id uuid" >/dev/null
SNAP="select md5(string_agg(x, '|' order by x)) from (select oid::regprocedure::text || pg_get_functiondef(oid) x from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f' and proname <> 'radio_remarks'
  union all select table_name || column_name from information_schema.columns where table_schema = 'public' union all select tgname from pg_trigger where not tgisinternal) q"
BEFORE="$("${PSQL[@]}" -Atc "$SNAP")"
for _ in 1 2; do "${PSQL[@]}" -1 -f "$DIR/$(basename "$NEW")" >/dev/null 2>"$DIR/err" || { cat "$DIR/err"; exit 1; }; done
"${PSQL[@]}" -f "$DIR/host_scripts_test.sql"
OUT="${SAID_OUT:-$DIR/said.json}"
"${PSQL[@]}" -Atc "select jsonb_build_object('said', (select jsonb_agg(distinct jsonb_build_object('host', p.host_id, 'text', p.host_generated)) from public.radio_plays p where p.script_id is not null),
  'scripts', (select jsonb_agg(jsonb_build_object('host', host_id, 'kind', kind, 'line', line)) from public.radio_host_scripts), 'hosts', (select jsonb_object_agg(id, name) from public.radio_hosts),
  'stations', (select jsonb_agg(name) from public.radio_channels), 'blocks', (select jsonb_agg(name) from public.radio_blocks),
  'songs', (select jsonb_agg(jsonb_build_object('title', s.title, 'handle', p.handle, 'remarks', public.radio_remarks_for(s.id, 'line'))) from public.radio_tracks t join public.songs s on s.id = t.song_id left join public.profiles p on p.id = t.uploader_id))" > "$OUT"
node --experimental-strip-types --no-warnings "$ROOT/scripts/host-scripts-said.mjs" "$OUT"
"${PSQL[@]}" -1 -f "$DIR/host_scripts_undo.sql" >/dev/null 2>&1
[ "$BEFORE" = "$("${PSQL[@]}" -Atc "$SNAP")" ] || { echo 'the undo left something different'; exit 1; }
echo "Host lines database checks passed"
