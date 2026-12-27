#!/usr/bin/env bash
# Builds the little stand-in app with Android's own tools. Usage: build.sh <out.apk>
set -euo pipefail
cd "$(dirname "$0")"
OUT=$(realpath -m "$1"); T=$(mktemp -d)
BT=$(ls -d "$ANDROID_HOME"/build-tools/3[4-9]* | sort -V | tail -1); JAR=$(ls -d "$ANDROID_HOME"/platforms/android-3[4-9]*/android.jar | sort -V | tail -1)
javac -source 11 -target 11 -Xlint:-options -cp "$JAR" -d "$T/classes" Main.java
"$BT/d8" --min-api 26 --lib "$JAR" --output "$T" $(find "$T/classes" -name '*.class')
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -o "$T/a.apk"
(cd "$T" && zip -q a.apk classes.dex)
"$BT/zipalign" -f 4 "$T/a.apk" "$T/b.apk"
keytool -genkeypair -keystore "$T/k.jks" -storepass android -keypass android -alias k -keyalg RSA -dname CN=test -validity 30 2>/dev/null
"$BT/apksigner" sign --ks "$T/k.jks" --ks-pass pass:android --out "$OUT" "$T/b.apk"
