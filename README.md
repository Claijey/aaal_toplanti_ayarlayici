# AAAL Toplantı Ayarlayıcı

Türk liselerinin MEB/Bilsa formatındaki haftalık ders programı PDF dosyalarını tamamen çevrimdışı okuyarak kulüp toplantıları için en uygun saatleri hesaplayan, yüksek çözünürlüklü paylaşım kartı ve resmi faaliyet izin belgesi (`.docx` / A4 `.png`) üreten yerel Android uygulaması.

## Özellikler

- **PDF Ayrıştırıcı ve Gizli FKB/Mat Tespit Motoru** (`src/lib/parser.ts`, `src/lib/analysis.ts`)
  - `pdfjs-dist` worker ve CMap/standart fontlar yerel olarak paketlenir; internet veya CDN gerekmez.
  - Koordinat tabanlı (`item.transform`) X/Y eşleştirmeyle Türkçe karakterleri koruyarak tüm şubeleri okur.
  - Fen/Mat öğretmenlerinin farklı adla girdiği seçmeli dersleri otomatik olarak `isHiddenBranch` / `effectiveBranch` olarak işaretler; öğretmen branşları manuel değiştirilebilir.
- **Çoklu Seçimli Toplantı Optimizasyonu** (`src/lib/optimizer.ts`)
  - Çoklu kulüp profili, üye sayacı ve zorunlu şube desteği.
  - 10 korunacak ders kategorisi (`Gizli FKB/Mat` varsayılan açık), 6 zaman modu (tekil/blok, öğleden önce, öğleden sonra, kayan dilim, iki oturumlu bölünmüş plan, öğle arası sıfır kayıp bilgisi) ve 6 optimizasyon kriteri.
- **Paylaşım Kartı (Bento + 2D Matris)** (`src/lib/summaryImage.ts`)
  - `1080px` (`2x` Retina = `2160px` PNG), **Koyu (Obsidian)** ve **Açık (Editorial Light)** temalı anlık önizlemeli Şube × Ders Saati matrisi.
- **Faaliyet Sekmesi ve Resmi Belge Motoru** (`src/lib/activity.ts`, `src/lib/docxEngine.ts`, `src/lib/petitionPng.ts`)
  - Tekli ve toplu WhatsApp yapıştırmalı üye kadrosu yönetimi, `Planla` sekmesiyle şube sayısı senkronizasyonu.
  - Gömülü resmi okul dilekçe şablonu (`public/templates/faaliyet_sablon.docx`) üzerinde `pizzip` + `docxtemplater` ile çevrimdışı `.docx` üretimi (%100 `Times New Roman` XML zorlaması, özel `.docx` şablon yükleme desteği).
  - Aynı veri kaynağından `1240px` (`2x` = `2480px`) tam beyaz A4 resmi dilekçe `.png` çıktısı ve WhatsApp/idare metin kopyalama.
- **Gradle'sız Saf Java Android Kabuğu** (`android_shell/`)
  - AndroidX veya Gradle bağımlılığı yoktur; `MainActivity.java` içinde `127.0.0.1:18472` adresinden çalışan yerel HTTP sunucusu ile `assets/www/` servis edilir.
  - Çoklu PDF ve `.docx` seçimi (`onShowFileChooser`), yerel Galeri/Downloads kaydetme ve `MediaStore.Downloads` üzerinden yerel Paylaş/Birlikte Aç köprüsü (`AAALBridge`) içerir.

## Dizin Yapısı

```text
src/                Vite + React + TypeScript + Tailwind arayüz ve motorlar
public/templates/   Etiketlenmiş varsayılan resmi faaliyet .docx şablonu
tests/              Vitest test paketleri (parser, optimizer, activity, docx, png)
android_shell/      Gradle'sız saf Java WebView kabuğu
build-apk.sh        Otomatik test, web build ve saf CLI APK derleme betiği
```

## Yerel Derleme (ARM64 Linux / Android)

Gerekli hafif CLI araçları: `node`, `npm`, `javac`, `d8` (veya `dx`), `aapt`, `zip`, `zipalign`, `apksigner`, `keytool` ve `android.jar` (kaynak bağlama için `resources.arsc` yoksa `/system/framework/framework-res.apk` kullanılır).

```bash
bash build-apk.sh
```

Betik sırasıyla TypeScript kontrolünü, Vitest testlerini (`sample_pdfs/` klasörü varsa gerçek PDF testleri dahil), Vite üretim derlemesini ve `javac → d8 → aapt → zipalign → apksigner` hattını çalıştırıp imzalı `Slot.apk` dosyasını proje köküne üretir.

## Testler

```bash
npm test
```

> Not: `sample_pdfs/` ve `template_samples/` yerel okul verisi içerdiği için `.gitignore` ile depo dışında tutulur.
