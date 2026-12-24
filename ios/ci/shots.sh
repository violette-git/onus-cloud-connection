#!/usr/bin/env bash
# Runs the simulator build on an ordinary iPhone and on iPhone Duo and takes pictures. Usage: shots.sh <App.app> <out folder> <phone|duo>
set -uo pipefail
app=$1
out=$2
which=${3:-phone}
here=$(cd "$(dirname "$0")" && pwd)
id=com.spottventures.onus
mkdir -p "$out"
# A crash report window of one of the simulator's own apps would sit over everything.
defaults write com.apple.CrashReporter DialogType none

find_device() { # the newest system that has a device with exactly this name
  xcrun simctl list devices available -j | python3 -c '
import json, re, sys
found = [([int(n) for n in re.findall(r"\d+", r.split("iOS")[-1])], d["udid"]) for r, ds in json.load(sys.stdin)["devices"].items() if "iOS" in r for d in ds if d["name"] == sys.argv[1]]
print(max(found)[1] if found else "")' "$1"
}

say() { echo "$(date +%T) $*" | tee -a "$out/timeline.txt"; }

limit() { # macOS has no timeout command
  perl -e 'alarm shift; exec @ARGV' "$@"
}

steps() { # restarts the app and lets it follow these links
  say "steps $1"
  limit 60 xcrun simctl launch --terminate-running-process "$dev" "$id" -onusSteps "$1" >> "$out/launch.txt" 2>&1
}

shot() { say "shot $1"; # name; iPhone Duo has two screens and the one that is off comes out black
  if [ "${duo:-}" ]; then
    limit 30 xcrun simctl io "$dev" screenshot --display="$screen" "$out/$1.png" > /dev/null 2>> "$out/errors.txt"
  else
    limit 30 xcrun simctl io "$dev" screenshot "$out/$1.png" > /dev/null 2>> "$out/errors.txt"
  fi
}

boot() {
  dev=$1
  say "boot $dev"
  limit 120 xcrun simctl boot "$dev" 2>> "$out/errors.txt"
  limit 240 xcrun simctl bootstatus "$dev" -b > /dev/null 2>&1
  say booted
  # Right after a first start the simulator is still setting itself up, and an install can hang until it is done.
  for try in 1 2 3 4; do
    limit 150 xcrun simctl install "$dev" "$app" 2>> "$out/errors.txt" && say "installed, try $try" && return 0
    say "no install yet, try $try"
    sleep 15
  done
  echo "::error title=install::the app did not install"
  failed=1
  return 1
}

logs() { # what the app itself said
  limit 60 xcrun simctl spawn "$dev" log show --last 15m --style compact --predicate 'subsystem == "com.spottventures.onus" OR (process == "App" AND (eventMessage CONTAINS "OnusFold" OR eventMessage CONTAINS "Fatal" OR eventMessage CONTAINS "WebView failed"))' > "$out/$1-log.txt" 2>&1
  cp -r ~/Library/Logs/DiagnosticReports/App-*.ips "$out/" 2> /dev/null
}

# 1. An ordinary iPhone: a few pages, then the player.
phone=$(find_device "iPhone 18 Pro")
[ "$phone" ] || phone=$(find_device "iPhone 17")
duo_id=$(find_device "iPhone Duo")
if [ "$which" = phone ] && boot "$phone"; then
  steps "8;onus://debug/page"
  sleep 2 && shot phone-0-launch
  sleep 18 && shot phone-1-listen
  for page in explore community you login; do
    steps "onus://open/$page;8;onus://debug/page"
    sleep 12 && shot "phone-2-$page"
  done
  steps "3;onus://debug/radio;14;onus://debug/state;6;onus://debug/pause;4;onus://debug/resume;8;onus://debug/state;2;onus://debug/radio?channel=heavy;14;onus://debug/state;2;onus://debug/songs;12;onus://debug/state;1;onus://debug/seek?ms=60000;5;onus://debug/state;1;onus://debug/next;9;onus://debug/state"
  sleep 20 && shot phone-3-radio
  sleep 52 && shot phone-4-song
  logs phone
fi

# 2. iPhone Duo: closed, open, half-open, turned.
duo=; [ "$which" = duo ] && duo=$duo_id
if [ "$duo" ] && boot "$duo"; then
  limit 30 xcrun simctl io "$duo" enumerate > "$out/duo-screens.txt" 2>&1
  hub=$(find "$(xcode-select -p)/.." -maxdepth 3 -name "Device*Hub.app" 2> /dev/null | head -1)
  echo "Device Hub: $hub" > "$out/device-hub.txt"
  limit 30 open -a "$hub" 2>> "$out/errors.txt"
  sleep 15
  limit 45 osascript -l JavaScript "$here/device-hub.js" dump >> "$out/device-hub.txt" 2>&1
  limit 20 screencapture -x "$out/device-hub.png"
  steps "8;onus://debug/page"
  sleep 20
  for screen in 1 3; do shot "duo-start-screen$screen"; done
  pose() { limit 45 osascript -l JavaScript "$here/device-hub.js" press "$1" >> "$out/device-hub.txt" 2>&1; sleep 8; limit 20 screencapture -x "$out/hub-$(echo "$1" | tr 'A-Z ' 'a-z-').png"; }
  pose Closed
  screen=1
  shot duo-closed-listen
  for page in radio explore; do steps "onus://open/$page;8;onus://debug/page"; sleep 11; shot "duo-closed-$page"; done
  pose Open
  screen=3
  shot duo-open-explore
  for page in radio library login; do steps "onus://open/$page;8;onus://debug/page"; sleep 11; shot "duo-open-$page"; done
  pose "Partially Open"
  shot duo-half-login
  steps "onus://open/radio;8;onus://debug/page"; sleep 11; shot duo-half-radio
  limit 40 osascript -l JavaScript "$here/device-hub.js" press "Rotate Left" >> "$out/device-hub.txt" 2>&1
  sleep 6; shot duo-half-turned-radio
  pose Open
  shot duo-open-turned-radio
  limit 20 screencapture -x "$out/device-hub-end.png"
  logs duo
fi
ls -la "$out"
exit "${failed:-0}"
