#!/usr/bin/env bash
# Ajustes no projeto Android gerado pelo Capacitor: permissão de câmera e ícone do app.
set -e
M=android/app/src/main/AndroidManifest.xml
grep -q 'android.permission.CAMERA' "$M" || sed -i 's#<application#<uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n    <application#' "$M"
R=android/app/src/main/res
rm -rf "$R"/mipmap-anydpi-v26
for pair in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  d=${pair%%:*}; s=${pair##*:}
  mkdir -p "$R/mipmap-$d"
  convert icons/icon-512.png -resize ${s}x${s} "$R/mipmap-$d/ic_launcher.png"
  cp "$R/mipmap-$d/ic_launcher.png" "$R/mipmap-$d/ic_launcher_round.png"
  cp "$R/mipmap-$d/ic_launcher.png" "$R/mipmap-$d/ic_launcher_foreground.png"
done
echo "android-setup ok"
