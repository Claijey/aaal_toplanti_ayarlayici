// Çevrimdışı istemci tarafı DOCX şablon doldurma motoru (pizzip + docxtemplater).
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { DEFAULT_SCHOOL_NAME } from './constants';
import { suggestDateForWeekday, type ActivityReport } from './activity';
import { periodRange, timeRange } from './optimizer';
import type { ActivityReportMeta, Candidate } from './types';

export const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const DEFAULT_TEMPLATE_URL = './templates/faaliyet_sablon.docx';
const CUSTOM_TEMPLATE_KEY = 'aaal_custom_docx_template_v1';
const MAX_CUSTOM_TEMPLATE_BYTES = 3 * 1024 * 1024; // 3 MB

const TNR_RFONTS =
  '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>';
const THEME_ATTR_RE =
  /\s+w:(?:asciiTheme|hAnsiTheme|eastAsiaTheme|csTheme|cstheme)="[^"]*"/g;
const RFONTS_RE = /<w:rFonts\b[^>]*?(?:\/>|>[\s\S]*?<\/w:rFonts>)/g;

export interface CustomTemplateRecord {
  name: string;
  base64: string;
  updatedAt: string;
}

export interface DocxStudentRow {
  sira: number;
  okul_no: string;
  ad_soyad: string;
  sinif: string;
  izinli_dersler: string;
  cikacagi_dersler: string;
  sinifta_kalacagi_dersler: string;
  calisma_tarihi_ve_saati: string;
}

export interface DocxTemplateData {
  okul_adi: string;
  kulup_adi: string;
  tarih: string;
  ust_tarih: string;
  gun: string;
  saat_araligi: string;
  konu: string;
  danisman_ogretmen: string;
  danisman_unvan: string;
  mudur_adi: string;
  mudur_unvan: string;
  toplam_ogrenci: number;
  ogrenciler: DocxStudentRow[];
}

export interface TemplateTagDoc {
  tag: string;
  desc: string;
  scope: 'general' | 'loop';
}

export const TEMPLATE_TAGS: TemplateTagDoc[] = [
  { tag: '{okul_adi}', desc: 'Okul adı', scope: 'general' },
  { tag: '{kulup_adi}', desc: 'Kulüp adı (sondaki "Kulübü" eki otomatik sadeleşir)', scope: 'general' },
  { tag: '{tarih}', desc: 'Faaliyet tarihi (GG.AA.YYYY)', scope: 'general' },
  { tag: '{ust_tarih}', desc: '"Tarihi üst başlıkta göster" açıkken sağ üst tarih', scope: 'general' },
  { tag: '{gun}', desc: 'Toplantı günü (ör. Perşembe)', scope: 'general' },
  { tag: '{saat_araligi}', desc: 'Saat ve ders aralığı (ör. 08:00–15:05 (1–8. ders))', scope: 'general' },
  { tag: '{konu}', desc: 'Faaliyet / toplantı konusu', scope: 'general' },
  { tag: '{danisman_ogretmen}', desc: 'Danışman öğretmen adı', scope: 'general' },
  { tag: '{danisman_unvan}', desc: 'Danışman branş / ünvanı', scope: 'general' },
  { tag: '{mudur_adi}', desc: 'Okul müdürü / müdür yardımcısı adı', scope: 'general' },
  { tag: '{mudur_unvan}', desc: 'İmza ünvanı (ör. Okul Müdürü)', scope: 'general' },
  { tag: '{toplam_ogrenci}', desc: 'Toplam öğrenci sayısı', scope: 'general' },
  { tag: '{#ogrenciler} ... {/ogrenciler}', desc: 'Öğrenci tablo satırı döngüsü (tek satıra yerleştirin)', scope: 'loop' },
  { tag: '{sira}', desc: 'Sıra numarası', scope: 'loop' },
  { tag: '{okul_no}', desc: 'Öğrenci okul numarası', scope: 'loop' },
  { tag: '{ad_soyad}', desc: 'Öğrenci adı soyadı', scope: 'loop' },
  { tag: '{sinif}', desc: 'Şube (ör. 11İ)', scope: 'loop' },
  { tag: '{izinli_dersler}', desc: 'En kısa ders aralığı (ör. 1-6. Dersler arası)', scope: 'loop' },
  { tag: '{cikacagi_dersler}', desc: 'Çıkacağı benzersiz ders adları (virgülle ayrılmış)', scope: 'loop' },
  { tag: '{sinifta_kalacagi_dersler}', desc: 'Sınıfta kalacağı (FKB/Mat) dersler (özel şablon için)', scope: 'loop' },
  { tag: '{calisma_tarihi_ve_saati}', desc: 'AAAL şablonu için sade 1 veya 2 satırlı tarih, aralık ve ders adları', scope: 'loop' },
];

export interface DocxSaveResult {
  ok: boolean;
  location?: string;
  shared?: boolean;
  error?: string;
}

/** "Girişimcilik Kulübü" -> "Girişimcilik" (şablondaki "Kulübü çalışması" ile çiftlemeyi önler). */
function stripClubSuffix(name: string): string {
  return name.trim().replace(/\s+Kulübü$/i, '').replace(/\s+Kulubu$/i, '').trim() || name.trim();
}

/**
 * Ders saatlerini en kısa aralık biçiminde döndürür:
 * - [5]               -> "5. Ders"
 * - [1, 2]            -> "1-2. Dersler"
 * - [1, 2, 3, 4, 5, 6]-> "1-6. Dersler arası"
 * - [1, 2, 5, 6, 7, 8]-> "1-2, 5-8. Dersler"
 */
export function formatCompactPeriodRange(periods: number[]): string {
  if (!periods.length) return 'İzinli ders yok';
  const sorted = [...new Set(periods)].sort((a, b) => a - b);
  if (sorted.length === 1) return `${sorted[0]}. Ders`;

  const ranges: [number, number][] = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      ranges.push([start, end]);
      start = sorted[i];
      end = sorted[i];
    }
  }
  ranges.push([start, end]);

  if (ranges.length === 1) {
    const [a, b] = ranges[0];
    return b - a + 1 >= 3 ? `${a}-${b}. Dersler arası` : `${a}-${b}. Dersler`;
  }
  const text = ranges.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(', ');
  return `${text}. Dersler`;
}

/**
 * "Çalışma Tarihi ve Saati" hücresi için sade 1 veya 2 satırlık metin üretir.
 * Ön ek ("Çıkacağı:"), ders numarası veya "Sınıfta kalacağı" satırı eklemez.
 */
export function formatWorkScheduleCell(
  dateText: string,
  periods: number[],
  uniqueLessons: string[],
  dateInHeader: boolean,
): string {
  const rangeText = formatCompactPeriodRange(periods);
  const lessonsText = uniqueLessons.join(', ');

  if (dateInHeader) {
    return lessonsText ? `${rangeText}\n${lessonsText}` : rangeText;
  }

  const prefix = dateText ? `${dateText} · ${rangeText}` : rangeText;
  if (!lessonsText) return prefix;

  const oneLine = `${prefix} — ${lessonsText}`;
  return oneLine.length <= 46 ? oneLine : `${prefix}\n${lessonsText}`;
}

/** GG.AA.YYYY veya GG/AA/YYYY tarihinden `Faaliyet_Raporu_GG-AA-YYYY.docx` üretir. */
export function buildDocxFileName(dateStr: string): string {
  const m = dateStr.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (m) {
    const dd = m[1].padStart(2, '0');
    const mm = m[2].padStart(2, '0');
    return `Faaliyet_Raporu_${dd}-${mm}-${m[3]}.docx`;
  }
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `Faaliyet_Raporu_${dd}-${mm}-${now.getFullYear()}.docx`;
}

/** Her öğrencinin çıkacağı benzersiz ders adlarını `byPeriod` sırasıyla çıkarır (virgüllü ders adlarını bozmaz). */
function collectUniqueLessonsByMember(report: ActivityReport): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const p of report.byPeriod) {
    for (const e of p.excused) {
      let list = map.get(e.member.id);
      if (!list) {
        list = [];
        map.set(e.member.id, list);
      }
      const name = e.name.trim();
      if (name && !list.includes(name)) list.push(name);
    }
  }
  return map;
}

/** Faaliyet raporu + toplantı planı + meta veriden docxtemplater veri nesnesi oluşturur. */
export function buildDocxTemplateData(
  report: ActivityReport,
  meta: ActivityReportMeta,
  candidate: Candidate,
  clubName: string,
): DocxTemplateData {
  const dateText = meta.date.trim() || suggestDateForWeekday(candidate.day);
  const dateInHeader = Boolean(meta.dateInHeader);
  const hourText = `${timeRange(candidate)} (${periodRange(candidate)})`;
  const cleanClub = stripClubSuffix(clubName || 'Kulüp');
  const lessonsByMember = collectUniqueLessonsByMember(report);

  const ogrenciler: DocxStudentRow[] = report.rows.map((r) => {
    const uniqueLessons = r.missingClass ? [] : lessonsByMember.get(r.member.id) ?? [];
    const rangeText = r.missingClass ? 'Program yok' : formatCompactPeriodRange(r.excusedPeriods);
    const cellText = r.missingClass
      ? dateInHeader
        ? 'Program yok'
        : `${dateText} · Program yok`
      : formatWorkScheduleCell(dateText, r.excusedPeriods, uniqueLessons, dateInHeader);
    const blockedText =
      meta.includeBlockedColumn && r.blockedPeriods.length > 0 ? r.blockedLessonsText : '';

    return {
      sira: r.no,
      okul_no: r.member.studentNo || '',
      ad_soyad: r.member.fullName,
      sinif: r.member.className,
      izinli_dersler: rangeText,
      cikacagi_dersler: r.missingClass ? 'Şube PDF yüklenmemiş' : uniqueLessons.join(', '),
      sinifta_kalacagi_dersler: blockedText,
      calisma_tarihi_ve_saati: cellText,
    };
  });

  return {
    okul_adi: meta.schoolName.trim() || DEFAULT_SCHOOL_NAME,
    kulup_adi: cleanClub,
    tarih: dateText,
    ust_tarih: dateInHeader ? dateText : '',
    gun: candidate.dayName,
    saat_araligi: hourText,
    konu: meta.topic.trim() || `${cleanClub} Kulübü Çalışması`,
    danisman_ogretmen: meta.advisorName.trim(),
    danisman_unvan: meta.advisorTitle?.trim() || 'Danışman Öğretmen',
    mudur_adi: meta.principalName.trim(),
    mudur_unvan: meta.principalTitle.trim() || 'Okul Müdürü',
    toplam_ogrenci: report.totalStudents,
    ogrenciler,
  };
}

/** XML metninde tüm fontları ve docDefaults/run düğümlerini Times New Roman olarak zorlar. */
function forceTimesNewRomanInXml(xml: string, ensureRuns: boolean): string {
  let out = xml.replace(THEME_ATTR_RE, '');
  out = out.replace(RFONTS_RE, TNR_RFONTS);

  if (out.includes('<w:docDefaults>')) {
    out = out.replace(/<w:docDefaults>[\s\S]*?<\/w:docDefaults>/, (block) => {
      if (block.includes('<w:rFonts')) return block;
      if (/<w:rPr(?:\s[^>]*)?>/.test(block)) {
        return block.replace(/<w:rPr(?:\s[^>]*)?>/, (open) => `${open}${TNR_RFONTS}`);
      }
      if (block.includes('<w:rPr/>')) {
        return block.replace('<w:rPr/>', `<w:rPr>${TNR_RFONTS}</w:rPr>`);
      }
      return block.replace(
        '<w:rPrDefault>',
        `<w:rPrDefault><w:rPr>${TNR_RFONTS}</w:rPr>`,
      );
    });
  }

  if (ensureRuns) {
    out = out.replace(
      /(<w:r(?:\s[^>]*)?>)([\s\S]*?)(<\/w:r>)/g,
      (_, open: string, inner: string, close: string) => {
        if (/<w:rPr(?:\s[^>]*)?>/.test(inner)) {
          if (!inner.includes('<w:rFonts')) {
            inner = inner.replace(/<w:rPr(?:\s[^>]*)?>/, (rpr) => `${rpr}${TNR_RFONTS}`);
          }
        } else if (inner.includes('<w:rPr/>')) {
          inner = inner.replace('<w:rPr/>', `<w:rPr>${TNR_RFONTS}</w:rPr>`);
        } else {
          inner = `<w:rPr>${TNR_RFONTS}</w:rPr>${inner}`;
        }
        return `${open}${inner}${close}`;
      },
    );
  }
  return out;
}

/**
 * Üretilen `.docx` arşivinde `word/styles.xml`, `word/document.xml`, header/footer ve
 * `word/numbering.xml` içindeki tüm tema fontlarını silip %100 Times New Roman zorlar.
 */
export function enforceTimesNewRoman(zip: PizZip): void {
  const names = Object.keys(zip.files);
  for (const name of names) {
    const file = zip.file(name);
    if (!file || file.dir) continue;
    const isStyles = name === 'word/styles.xml';
    const isDoc = name === 'word/document.xml';
    const isHeaderFooter = /^word\/(?:header|footer)\d*\.xml$/i.test(name);
    const isNumbering = name === 'word/numbering.xml';
    if (!isStyles && !isDoc && !isHeaderFooter && !isNumbering) continue;
    const raw = file.asText();
    const patched = forceTimesNewRomanInXml(raw, isDoc || isHeaderFooter);
    zip.file(name, patched);
  }
}

/** Verilen `.docx` şablon baytlarını `docxtemplater` ile doldurup TNR post-process uygular. */
export function fillDocxTemplate(
  templateBytes: ArrayBuffer | Uint8Array,
  data: DocxTemplateData,
): Uint8Array {
  const input = templateBytes instanceof Uint8Array ? templateBytes : new Uint8Array(templateBytes);
  const zip = new PizZip(input);
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => '',
  });
  doc.render(data);
  const outZip = doc.getZip();
  enforceTimesNewRoman(outZip);
  return outZip.generate({
    type: 'uint8array',
    mimeType: DOCX_MIME,
    compression: 'DEFLATE',
  });
}

/** Gömülü varsayılan okul şablonunu (`./templates/faaliyet_sablon.docx`) yerel olarak yükler. */
export async function loadDefaultTemplateBytes(): Promise<Uint8Array> {
  const url = new URL(DEFAULT_TEMPLATE_URL, document.baseURI).href;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Varsayılan şablon yüklenemedi (HTTP ${resp.status}).`);
  }
  return new Uint8Array(await resp.arrayBuffer());
}

/** Yığın güvenli Uint8Array -> Base64 dönüşümü. */
export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

export function base64ToBytes(base64: string): Uint8Array {
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function loadCustomTemplate(): CustomTemplateRecord | null {
  try {
    const raw = localStorage.getItem(CUSTOM_TEMPLATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CustomTemplateRecord>;
    if (typeof parsed.name === 'string' && typeof parsed.base64 === 'string' && parsed.base64.length > 0) {
      return {
        name: parsed.name,
        base64: parsed.base64,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCustomTemplate(
  name: string,
  bytes: Uint8Array,
): { ok: boolean; error?: string; record?: CustomTemplateRecord } {
  if (bytes.byteLength > MAX_CUSTOM_TEMPLATE_BYTES) {
    return { ok: false, error: 'Şablon dosyası 3 MB sınırını aşıyor.' };
  }
  try {
    const zip = new PizZip(bytes);
    if (!zip.file('word/document.xml')) {
      return { ok: false, error: 'Geçersiz .docx dosyası (word/document.xml bulunamadı).' };
    }
    new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      nullGetter: () => '',
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Şablon etiket hatası: ${err.message}` : 'Geçersiz .docx şablonu.',
    };
  }

  try {
    const record: CustomTemplateRecord = {
      name,
      base64: bytesToBase64(bytes),
      updatedAt: new Date().toLocaleDateString('tr-TR'),
    };
    localStorage.setItem(CUSTOM_TEMPLATE_KEY, JSON.stringify(record));
    return { ok: true, record };
  } catch {
    return { ok: false, error: 'Yerel depolama alanı dolu; şablon kaydedilemedi.' };
  }
}

export function clearCustomTemplate(): void {
  try {
    localStorage.removeItem(CUSTOM_TEMPLATE_KEY);
  } catch {
    // yoksay
  }
}

/** Aktif şablon baytlarını döndürür (özel varsa onu, yoksa gömülü okul şablonunu). */
export async function getActiveTemplateBytes(custom: CustomTemplateRecord | null): Promise<Uint8Array> {
  if (custom) return base64ToBytes(custom.base64);
  return loadDefaultTemplateBytes();
}

/**
 * Üretilen `.docx` belgesini kaydeder ve istenirse Android yerel Paylaş/Birlikte Aç menüsünü açar.
 */
export async function saveOrShareDocx(
  bytes: Uint8Array,
  fileName: string,
  share: boolean,
): Promise<DocxSaveResult> {
  const safeName = fileName.endsWith('.docx') ? fileName : `${fileName}.docx`;

  if (window.AAALBridge) {
    const fn = share ? window.AAALBridge.saveAndShareFile : window.AAALBridge.saveFile;
    if (typeof fn === 'function') {
      try {
        const base64 = bytesToBase64(bytes);
        const raw = fn.call(window.AAALBridge, base64, safeName, DOCX_MIME);
        return JSON.parse(raw) as DocxSaveResult;
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'DOCX kaydedilemedi.',
        };
      }
    }
  }

  const blobPart: BlobPart = new Uint8Array(bytes);
  const blob = new Blob([blobPart], { type: DOCX_MIME });

  if (share && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], safeName, { type: DOCX_MIME });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: safeName });
        return { ok: true, location: safeName, shared: true };
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: false, error: 'Paylaşım iptal edildi.' };
      }
    }
  }

  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { ok: true, location: safeName, shared: false };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'İndirme başlatılamadı.',
    };
  }
}
