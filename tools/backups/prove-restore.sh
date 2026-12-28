#!/usr/bin/env bash
# Proves that a real copy opens and restores, in a throwaway database on this machine.
#
# This repository and its logs are public, so nothing from the copy may be printed: only counts and yes/no.
# The key that opens the test copy is made here, never leaves this machine, and dies with it. What goes to
# the "backup-proof" branch is public by nature: the lock (public key) and the SHA-256 of a one-time word.
set -euo pipefail
set +x
W=$(mktemp -d); chmod 700 "$W"; export GNUPGHOME="$W/gpg"; mkdir -m 700 "$GNUPGHOME"
trap 'rm -rf "$W"' EXIT
DB=postgresql://postgres:postgres@127.0.0.1:54322/postgres
q() { psql "$DB" -XAt -v ON_ERROR_STOP=1 -c "$1" 2>/dev/null; }

gpg --batch --quiet --passphrase '' --quick-generate-key 'restore test' rsa3072 cert 1d
FP=$(gpg --list-keys --with-colons | awk -F: '/^fpr/{print $10; exit}')
gpg --batch --quiet --passphrase '' --quick-add-key "$FP" rsa3072 encr 1d
openssl rand -hex 32 | tr -d '\n' > "$W/word"
git worktree add -q --orphan -b backup-proof "$W/proof"
gpg --armor --export "$FP" > "$W/proof/public-key.asc"
sha256sum "$W/word" | cut -c1-64 > "$W/proof/word-sha256.txt"
git -C "$W/proof" add -A
git -C "$W/proof" -c user.name=onus-backup-test -c user.email=actions@users.noreply.github.com commit -qm "One-time lock for a restore test"
git -C "$W/proof" push -qf origin backup-proof
echo "The one-time lock is ready. Waiting for the timer to pick it up."

printf 'header = "x-test: %s"\n' "$(cat "$W/word")" > "$W/curl"; chmod 600 "$W/curl"
for i in $(seq 1 90); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' -K "$W/curl" "$TIMER/ready")" = 200 ] && break
  [ "$i" = 90 ] && { echo "The timer never answered"; exit 1; }
  sleep 10
done
echo "Timer says: $(curl -sf -K "$W/curl" -X POST "$TIMER/run")"
curl -sf -K "$W/curl" "$TIMER/copy" -o "$W/copy.pgp"
echo "Locked copy: $(stat -c %s "$W/copy.pgp") bytes"
if grep -qaiE 'CREATE TABLE|@gmail' "$W/copy.pgp"; then echo "FAIL: readable text in the locked copy"; exit 1; fi
gpg --batch --quiet --decrypt "$W/copy.pgp" > "$W/copy.sql" 2>/dev/null
echo "Opened: $(stat -c %s "$W/copy.sql") bytes, ends properly: $(tail -1 "$W/copy.sql" | grep -c 'ends here')"
rm -rf "$GNUPGHOME"

# An empty table set of Supabase's own that only its local version has. Not ours, so it would only blur the comparison.
psql "${DB/postgres:postgres@/supabase_admin:postgres@}" -Xq -c 'drop schema if exists _realtime cascade' > /dev/null 2>&1 || echo "(kept the local _realtime tables)"

if ! psql "$DB" -Xq -f "$W/copy.sql" > /dev/null 2> "$W/err"; then
  echo "FAIL: restore stopped"; grep -m1 'ERROR' "$W/err" | grep -oE 'copy.sql:[0-9]+: ERROR: +([A-Za-z_]+ ){1,6}' || true
  exit 1
fi
echo "Restored without errors."
psql "$DB" -XAt -v ON_ERROR_STOP=1 -c 'select backup_private.dump()' > "$W/again.sql"
same=0; python3 tools/backups/compare.py "$W/copy.sql" "$W/again.sql" || same=1

# The restored database behind Supabase's own sign-in and data services, as a visitor and as the owner.
eval "$(supabase status --workdir "$SUPA" -o env 2>/dev/null | grep -E '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY)=')"
echo "::add-mask::$SERVICE_ROLE_KEY"
q "notify pgrst, 'reload schema'" ; sleep 5
echo "Songs a visitor can read: $(curl -s "$API_URL/rest/v1/songs?select=id" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" | jq 'if type=="array" then length else "refused" end')"
echo "Songs in the database: $(q 'select count(*) from public.songs')"
echo "Sign-in accounts the sign-in service sees: $(curl -s "$API_URL/auth/v1/admin/users" -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" | jq '.users | if type=="array" then length else "refused" end')"
echo "Accounts with a profile: $(q 'select count(*) from auth.users u join public.profiles p on p.id = u.id')"
echo "Live sign-in tokens in the copy: $(q 'select (select count(*) from auth.sessions) + (select count(*) from auth.refresh_tokens)')"
exit $same
