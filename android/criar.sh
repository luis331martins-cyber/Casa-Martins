#!/usr/bin/env bash
# Cria o APK sem Android Studio. Precisa de: javac, aapt, zipalign, apksigner, dalvik-exchange (todos no Ubuntu).
# O dalvik-exchange não aceita lambdas: usa classes anónimas no código.
#   ANDROID_JAR  android-all (Robolectric, Maven Central) ou android.jar do SDK, API 34
#   CHAVE, SENHA ficheiro .p12 e senha para assinar. Nunca os guardes no repositório, que é público.
# Uso: android/criar.sh saida.apk
set -euo pipefail
cd "$(dirname "$0")"; saida=$(realpath -m "$1"); t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
mkdir "$t/c" "$t/d"
javac -nowarn -source 8 -target 8 -classpath "$ANDROID_JAR" -d "$t/c" src/pt/casamartins/gps/*.java
dalvik-exchange --dex --min-sdk-version=21 --output="$t/d/classes.dex" "$t/c"
aapt package -f -M AndroidManifest.xml -S res -I "$ANDROID_JAR" -F "$t/a.apk"
(cd "$t/d" && aapt add "$t/a.apk" classes.dex >/dev/null)
zipalign -f 4 "$t/a.apk" "$t/b.apk"
apksigner sign --ks "$CHAVE" --ks-pass env:SENHA --out "$saida" "$t/b.apk"
rm -f "$saida.idsig"
