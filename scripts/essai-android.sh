#!/usr/bin/env bash
# Essai de l'application Android sur l'appareil (réel ou simulé) relié : installe, lance les essais, récupère les photos d'écran dans essai/.
set -uo pipefail
cd "$(dirname "$0")/.."
adb install -r -g android/app/build/outputs/apk/debug/app-debug.apk && adb install -r -g android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk || exit 1
adb shell settings put global window_animation_scale 0; adb shell settings put global hide_error_dialogs 1; adb emu geo fix 5.77 45.3 || true; adb logcat -c
adb shell am instrument -w -e class fr.fsggb.scoutmap.EssaiTest fr.fsggb.scoutmap.test/androidx.test.runner.AndroidJUnitRunner | tee essai.txt
adb logcat -d -s ESSAI:I ScoutMap:I AndroidRuntime:E chromium:E | tail -80
adb pull /sdcard/Android/data/fr.fsggb.scoutmap/files/essai essai
# l'application se remplace-t-elle toute seule ? (la date de mise à jour du paquet doit changer sans que personne ne touche l'écran)
quand() { adb shell dumpsys package fr.fsggb.scoutmap | grep -m1 lastUpdateTime; }
avant=$(quand); adb shell am instrument -w -e class fr.fsggb.scoutmap.MajEssai fr.fsggb.scoutmap.test/androidx.test.runner.AndroidJUnitRunner | tail -3
apres=$(quand); echo "ESSAI mise à jour seule : $avant -> $apres"; [ "$avant" != "$apres" ] || { echo "ÉCHEC : l'application ne s'est pas remplacée"; exit 1; }
grep -q "^OK (" essai.txt
