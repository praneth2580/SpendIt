#!/usr/bin/env bash
# Sync web assets and build a release APK signed with the shared android-signing key.
#
# Versions up to 0.4 were signed with keys whose passphrase was lost (see the android-signing
# README). From 0.5 on, Gradle signs with the new shared key alone, so copies of 0.4 and
# earlier have to be uninstalled once before installing.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ANDROID_DIR="$ROOT/android"
PROPS="${GRADLE_USER_HOME:-$HOME/.gradle}/gradle.properties"
APK_RELEASE="$ANDROID_DIR/app/build/outputs/apk/release/app-release.apk"
APK_OUT="${SPENDT_RELEASE_APK_OUT:-$ANDROID_DIR/app/build/outputs/apk/release/SpendIt-release.apk}"

# shellcheck source=android-env.sh
source "$ROOT/scripts/android-env.sh"

usage() {
  cat <<EOF
Usage: android-release-apk.sh [options]

Builds a signed release APK (assembleRelease).

Options:
  --no-sync   Skip npm build + cap sync (only run Gradle)
  -h, --help  Show this help

Prerequisites:
  android-signing/restore.sh     # shared release key

Set SPENDT_JAVA_HOME to build with a specific JDK (needs Java 21).
EOF
}

NO_SYNC=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-sync) NO_SYNC=1; shift ;;
    -h | --help) usage; exit 0 ;;
    *)
      echo "Unknown option: $1" >&2
      usage
      exit 1
      ;;
  esac
done

require_android_sdk
require_android_project

if ! grep -q '^RELEASE_STORE_FILE=' "$PROPS" 2>/dev/null; then
  echo "The shared release key isn't set up. Run restore.sh in the android-signing folder." >&2
  exit 1
fi

if [[ "$NO_SYNC" -eq 0 ]]; then
  echo "Syncing web build into android/..."
  npm run build --prefix "$ROOT"
  bash "$ROOT/scripts/cap.sh" sync android
fi

echo "Building signed release APK..."
cd "$ANDROID_DIR"
./gradlew ${SPENDT_JAVA_HOME:+-Dorg.gradle.java.home="$SPENDT_JAVA_HOME"} assembleRelease

if [[ ! -f "$APK_RELEASE" ]]; then
  echo "Release APK not found at: $APK_RELEASE" >&2
  exit 1
fi

SDK="${ANDROID_HOME:-$ANDROID_SDK_ROOT}"
# Windows only has apksigner.bat.
APKSIGNER="$( (ls -d "$SDK"/build-tools/*/apksigner "$SDK"/build-tools/*/apksigner.bat 2>/dev/null || true) | sort -V | tail -1)"
cp "$APK_RELEASE" "$APK_OUT"
"$APKSIGNER" verify --print-certs "$APK_OUT" | grep -E "Signer #1 certificate (DN|SHA-256)"

echo ""
echo "Signed release APK:"
echo "  $APK_OUT"
