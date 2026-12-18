#!/bin/sh
# Starts the uploader in the background and the station in front. If either stops, the
# container exits and Docker restarts it (restart: unless-stopped).
set -e
mkdir -p "${OUT_DIR:-/data/out}"
rm -rf "${OUT_DIR:-/data/out}"/*
python3 /app/uploader.py &
UP=$!
python3 /app/station.py &
ST=$!
while kill -0 $UP 2>/dev/null && kill -0 $ST 2>/dev/null; do sleep 5; done
kill $UP $ST 2>/dev/null || true
exit 1
