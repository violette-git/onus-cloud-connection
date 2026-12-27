#!/usr/bin/env bash
# Serves the built web app to the emulator and runs android-box-play.mjs against it.
# Usage: android-box-play.sh <apk> <built web app> <out dir> <kind> [minutes]
set -u
mkdir -p "$3"
mv "$2" dist
# The song files are not part of the web app, so those come from the site, as in android-fold-shots.sh.
echo 'export default { preview: { proxy: { "/radio/audio": { target: "https://onus-2rv.pages.dev", changeOrigin: true } } } };' > one-tap-preview.config.mjs
npx vite preview --config one-tap-preview.config.mjs --host 127.0.0.1 --port 4173 --strictPort > "$3/web.txt" 2>&1 &
WEB=$!
for _ in 1 2 3 4 5 6 7 8 9 10; do curl -sf -o /dev/null http://127.0.0.1:4173/ && break; sleep 1; done
timeout 2400 node .github/scripts/android-box-play.mjs "$1" check/other-sound.apk "$3" "$4" "${5:-6}"
CODE=$?
cat "$3/results.md"
kill "$WEB"
exit $CODE
