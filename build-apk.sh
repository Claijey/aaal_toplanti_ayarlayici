#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BUILD_DIR="${BUILD_DIR:-$HOME/.cache/aaal_toplanti_build}"
APK_STAGE="$BUILD_DIR/apk_build"
KEYSTORE="$BUILD_DIR/debug.keystore"
OUT_NAME="${OUT_NAME:-Slot.apk}"
OUT_APK="$PROJECT_ROOT/$OUT_NAME"

# 1. Arac ve android.jar kontrolu
for tool in node npm javac aapt zip zipalign apksigner keytool; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "HATA: Gerekli arac bulunamadi: $tool" >&2
    exit 1
  fi
done

DEX_TOOL=""
if command -v d8 >/dev/null 2>&1; then
  DEX_TOOL="d8"
elif command -v dx >/dev/null 2>&1; then
  DEX_TOOL="dx"
else
  echo "HATA: Ne d8 ne de dx bulunamadi." >&2
  exit 1
fi

ANDROID_JAR="${ANDROID_JAR:-}"
if [ -z "$ANDROID_JAR" ]; then
  for candidate in \
    "${PREFIX:-}/share/java/android.jar" \
    "/usr/share/java/android.jar" \
    "${ANDROID_HOME:-}/platforms/android-34/android.jar" \
    "${ANDROID_HOME:-}/platforms/android-33/android.jar" \
    "${ANDROID_HOME:-}/platforms/android-30/android.jar"; do
    if [ -n "$candidate" ] && [ -f "$candidate" ]; then
      ANDROID_JAR="$candidate"
      break
    fi
  done
fi

if [ -z "$ANDROID_JAR" ] || [ ! -f "$ANDROID_JAR" ]; then
  echo "HATA: android.jar bulunamadi. ANDROID_JAR degiskeniyle yolunu belirtin." >&2
  exit 1
fi

RES_APK="${RES_APK:-}"
if [ -z "$RES_APK" ]; then
  if unzip -l "$ANDROID_JAR" 2>/dev/null | grep -q "resources\.arsc"; then
    RES_APK="$ANDROID_JAR"
  elif [ -f "/system/framework/framework-res.apk" ]; then
    RES_APK="/system/framework/framework-res.apk"
  else
    RES_APK="$ANDROID_JAR"
  fi
fi

echo "==> Proje: $PROJECT_ROOT"
echo "==> Derleme alani: $BUILD_DIR"
echo "==> android.jar: $ANDROID_JAR | kaynak: $RES_APK | dex: $DEX_TOOL"

# 2. Kaynaklari dahili depolamadaki derleme alanina aktar (paylasilan depolama symlink desteklemez)
mkdir -p "$BUILD_DIR"
NEED_INSTALL=0
if [ ! -d "$BUILD_DIR/node_modules" ]; then
  NEED_INSTALL=1
elif ! cmp -s "$PROJECT_ROOT/package.json" "$BUILD_DIR/package.json" 2>/dev/null; then
  NEED_INSTALL=1
fi

rm -rf "$BUILD_DIR/src" "$BUILD_DIR/tests" "$BUILD_DIR/public" "$BUILD_DIR/dist"
tar -C "$PROJECT_ROOT" -cf - \
  --exclude='./node_modules' \
  --exclude='./dist' \
  --exclude='./android_shell' \
  --exclude='./sample_pdfs' \
  --exclude='./.dart_tool' \
  --exclude='./.github' \
  --exclude='./*.apk' \
  . | tar -C "$BUILD_DIR" -xf -

cd "$BUILD_DIR"
if [ "$NEED_INSTALL" -eq 1 ]; then
  echo "==> npm install calistiriliyor..."
  npm install --no-audit --no-fund
fi

# 3. TypeScript kontrolu + Vitest testleri
echo "==> TypeScript kontrolu..."
node node_modules/typescript/bin/tsc -b

if [ -d "$PROJECT_ROOT/sample_pdfs" ] && ls "$PROJECT_ROOT/sample_pdfs"/*.pdf >/dev/null 2>&1; then
  echo "==> sample_pdfs bulundu; parser ve optimizer Vitest testleri calistiriliyor..."
  SAMPLE_PDFS_DIR="$PROJECT_ROOT/sample_pdfs" node node_modules/vitest/vitest.mjs run
else
  echo "==> sample_pdfs bos veya yok; sentetik Vitest testleri calistiriliyor..."
  node node_modules/vitest/vitest.mjs run
fi

# 4. Vite uretim derlemesi ve android_shell/assets/www/ kopyasi
echo "==> Web uygulamasi derleniyor (vite build)..."
node node_modules/vite/bin/vite.js build

rm -rf "$PROJECT_ROOT/dist" "$PROJECT_ROOT/android_shell/assets/www"
mkdir -p "$PROJECT_ROOT/dist" "$PROJECT_ROOT/android_shell/assets/www"
cp -r "$BUILD_DIR/dist/." "$PROJECT_ROOT/dist/"
cp -r "$BUILD_DIR/dist/." "$PROJECT_ROOT/android_shell/assets/www/"

# 5. Saf Java + CLI APK derleme hatti (Gradle yok)
echo "==> Saf CLI APK derlemesi basliyor..."
rm -rf "$APK_STAGE"
mkdir -p "$APK_STAGE/gen" "$APK_STAGE/obj" "$APK_STAGE/dex"
cp -r "$PROJECT_ROOT/android_shell/AndroidManifest.xml" "$APK_STAGE/"
cp -r "$PROJECT_ROOT/android_shell/res" "$APK_STAGE/"
cp -r "$PROJECT_ROOT/android_shell/src" "$APK_STAGE/"
mkdir -p "$APK_STAGE/assets/www"
cp -r "$PROJECT_ROOT/android_shell/assets/www/." "$APK_STAGE/assets/www/"

cd "$APK_STAGE"

echo "  [1/6] aapt R.java uretimi..."
aapt package -f -m \
  -J gen \
  -M AndroidManifest.xml \
  -S res \
  -I "$RES_APK"

echo "  [2/6] javac derlemesi (Java 8 hedef)..."
JAVA_FILES=$(find gen src -name '*.java')
javac -encoding UTF-8 -source 1.8 -target 1.8 \
  -bootclasspath "$ANDROID_JAR" \
  -classpath "$ANDROID_JAR" \
  -d obj $JAVA_FILES

echo "  [3/6] classes.dex uretimi ($DEX_TOOL)..."
CLASS_FILES=$(find obj -name '*.class')
if [ "$DEX_TOOL" = "d8" ]; then
  d8 --min-api 24 --lib "$ANDROID_JAR" --output dex $CLASS_FILES
else
  dx --dex --output=dex/classes.dex obj
fi

echo "  [4/6] aapt kaynak ve assets/www paketleme..."
aapt package -f \
  -M AndroidManifest.xml \
  -S res \
  -A assets \
  -I "$RES_APK" \
  -F unsigned.apk

(cd dex && zip -q -u ../unsigned.apk classes.dex)

echo "  [5/6] zipalign (4 bayt hizalama)..."
zipalign -f -p 4 unsigned.apk aligned.apk

if [ ! -f "$KEYSTORE" ]; then
  echo "  [6/6] Yerel debug keystore olusturuluyor..."
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass android \
    -keypass android \
    -alias androiddebugkey \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=AAAL Debug,O=AAAL,C=TR" >/dev/null 2>&1
fi

echo "  [6/6] apksigner ile imzalama..."
apksigner sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:android \
  --key-pass pass:android \
  --ks-key-alias androiddebugkey \
  --out "$OUT_APK" \
  aligned.apk

# 6. Dogrulama ve boyut raporu
echo "==> Imza dogrulaniyor: $OUT_APK"
apksigner verify --verbose "$OUT_APK"

APK_SIZE=$(du -h "$OUT_APK" | cut -f1)
APK_BYTES=$(wc -c < "$OUT_APK" | tr -d ' ')
echo "==> Tamamlandi: $OUT_APK ($APK_SIZE / $APK_BYTES bayt)"
