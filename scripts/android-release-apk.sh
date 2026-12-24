#!/usr/bin/env bash
# Sync web assets and build a release APK signed with the shared android-signing key.
#
# v0.1 was signed with this project's own key (android/spendt-release.keystore). Android only
# accepts an update from a new key if the old one vouches for it, so the APK carries that proof
# (android/signing-lineage.bin, no secrets). Android 8.1 and older only know the old key.
# Both keys are therefore needed for every release.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ANDROID_DIR="$ROOT/android"
OLD_PROPS="$ANDROID_DIR/keystore.properties"
NEW_PROPS="${GRADLE_USER_HOME:-$HOME/.gradle}/gradle.properties"
LINEAGE="$ANDROID_DIR/signing-lineage.bin"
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
  android/keystore.properties    # the old key, restored with npm run cap:android:keystore:import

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

prop() { sed -nE "s/^$2=//p" "$1" | tail -1; }

if ! grep -q '^RELEASE_STORE_FILE=' "$NEW_PROPS" 2>/dev/null; then
  echo "The shared release key isn't set up. Run restore.sh in the android-signing folder." >&2
  exit 1
fi
if [[ ! -f "$OLD_PROPS" ]]; then
  echo "Missing $OLD_PROPS. Without the old key, installed apps can't update." >&2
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

APKSIGNER="$(ls -d "${ANDROID_HOME:-$ANDROID_SDK_ROOT}"/build-tools/*/apksigner | sort -V | tail -1)"
# Passed through the environment so they never show up in the process list.
OLD_STORE_PASS="$(prop "$OLD_PROPS" storePassword)"
OLD_KEY_PASS="$(prop "$OLD_PROPS" keyPassword)"
NEW_STORE_PASS="$(prop "$NEW_PROPS" RELEASE_STORE_PASSWORD)"
NEW_KEY_PASS="$(prop "$NEW_PROPS" RELEASE_KEY_PASSWORD)"
export OLD_STORE_PASS OLD_KEY_PASS NEW_STORE_PASS NEW_KEY_PASS
OLD_KEY=(--ks "$ANDROID_DIR/$(prop "$OLD_PROPS" storeFile)" --ks-key-alias "$(prop "$OLD_PROPS" keyAlias)"
  --ks-pass env:OLD_STORE_PASS --key-pass env:OLD_KEY_PASS)
NEW_KEY=(--ks "$(prop "$NEW_PROPS" RELEASE_STORE_FILE)" --ks-key-alias "$(prop "$NEW_PROPS" RELEASE_KEY_ALIAS)"
  --ks-pass env:NEW_STORE_PASS --key-pass env:NEW_KEY_PASS)

if [[ ! -f "$LINEAGE" ]]; then
  "$APKSIGNER" rotate --out "$LINEAGE" --old-signer "${OLD_KEY[@]}" --new-signer "${NEW_KEY[@]}"
fi
"$APKSIGNER" sign --lineage "$LINEAGE" --rotation-min-sdk-version 28 --out "$APK_OUT" \
  "${OLD_KEY[@]}" --next-signer "${NEW_KEY[@]}" "$APK_RELEASE"
"$APKSIGNER" verify "$APK_OUT"

echo ""
echo "Signed release APK:"
echo "  $APK_OUT"
