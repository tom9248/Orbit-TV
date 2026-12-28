#!/usr/bin/env bash
set -euo pipefail
MODE="${1:-device}"
ROOT="$(cd "$(dirname "$0")" && pwd)"
OUT="$(pwd)/ios-output"
mkdir -p "$OUT"
if [[ "$MODE" == simulator ]]; then
  SDK=iphonesimulator
  TARGET="$(uname -m)-apple-ios15.0-simulator"
  APP="$OUT/OrbitPlay-Simulator.app"
elif [[ "$MODE" == device ]]; then
  SDK=iphoneos
  TARGET=arm64-apple-ios15.0
  APP="$OUT/Payload/OrbitPlay.app"
else
  echo "Use device or simulator" >&2; exit 2
fi
rm -rf "$APP"; mkdir -p "$APP"
cp "$ROOT/Info.plist" "$APP/Info.plist"
/usr/libexec/PlistBuddy -c "Add :CFBundleSupportedPlatforms array" "$APP/Info.plist"
if [[ "$MODE" == simulator ]]; then PLATFORM=iPhoneSimulator; else PLATFORM=iPhoneOS; fi
/usr/libexec/PlistBuddy -c "Add :CFBundleSupportedPlatforms:0 string $PLATFORM" "$APP/Info.plist"
# Compile the native UIKit/WKWebView application using Apple's installed SDK.
xcrun --sdk "$SDK" swiftc -parse-as-library -O -target "$TARGET" -sdk "$(xcrun --sdk "$SDK" --show-sdk-path)" "$ROOT/OrbitPlay.swift" -o "$APP/OrbitPlay"
curl -fsSL --retry 3 https://tom9248.github.io/Orbit-TV/play-icon-192.png -o "$OUT/icon.png"
sips -z 120 120 "$OUT/icon.png" --out "$APP/AppIcon@2x.png" >/dev/null
sips -z 180 180 "$OUT/icon.png" --out "$APP/AppIcon@3x.png" >/dev/null
sips -z 76 76 "$OUT/icon.png" --out "$APP/AppIcon~ipad.png" >/dev/null
sips -z 152 152 "$OUT/icon.png" --out "$APP/AppIcon@2x~ipad.png" >/dev/null
plutil -lint "$APP/Info.plist"
file "$APP/OrbitPlay"
if [[ "$MODE" == simulator ]]; then
  codesign --force --sign - "$APP"
  codesign --verify "$APP"
else
  # This device archive is intentionally unsigned. The owner must sign and provision it before installation.
  codesign --remove-signature "$APP/OrbitPlay" 2>/dev/null || true
  (cd "$OUT" && /usr/bin/zip -qr Orbit-Play-v1.0-Unsigned.ipa Payload)
  unzip -t "$OUT/Orbit-Play-v1.0-Unsigned.ipa"
  shasum -a 256 "$OUT/Orbit-Play-v1.0-Unsigned.ipa" > "$OUT/Orbit-Play-v1.0-Unsigned.ipa.sha256"
fi
