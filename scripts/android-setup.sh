#!/usr/bin/env bash
# Ajustes no projeto Android gerado pelo Capacitor: permissão de câmera e ícone do app.
set -e
M=android/app/src/main/AndroidManifest.xml
grep -q 'android.permission.CAMERA' "$M" || sed -i 's#<application#<uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n    <application#' "$M"
R=android/app/src/main/res
rm -rf "$R"/mipmap-anydpi-v26
cp -r res-icons/* "$R"/
echo "android-setup ok"
