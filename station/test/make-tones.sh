#!/bin/sh
# Makes three 12 second test tones for the offline test.
cd "$(dirname "$0")"
for f in 440 660 880; do ffmpeg -v error -y -f lavfi -i "sine=frequency=$f:duration=12" -ac 2 -b:a 128k tone$f.mp3; done
