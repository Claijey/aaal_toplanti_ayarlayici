// MEB / e-Okul / Bilsa "HAFTALIK DERS PROGRAMI" sayfa ayrıştırıcısı.
// Saf fonksiyonlar: tarayıcı (pdfjs-dist) ve Node (Vitest, legacy build) aynı kodu kullanır.
import type { CellEntry, ClassSchedule, Lesson, Period, RawItem } from './types';

export const DAY_NAMES = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

/** Okul bilgisi okunamazsa kullanılacak MEB standart zaman çizelgesi (40 dk ders, 10 dk teneffüs, 45 dk öğle arası). */
export const DEFAULT_PERIODS: Period[] = [
  { index: 1, start: '08:00', end: '08:40' },
  { index: 2, start: '08:50', end: '09:30' },
  { index: 3, start: '09:40', end: '10:20' },
  { index: 4, start: '10:30', end: '11:10' },
  { index: 5, start: '11:20', end: '12:00' },
  { index: 6, start: '12:45', end: '13:25' },
  { index: 7, start: '13:35', end: '14:15' },
  { index: 8, start: '14:25', end: '15:05' },
  { index: 9, start: '15:15', end: '15:55' },
  { index: 10, start: '16:05', end: '16:45' },
];

const lower = (s: string) => s.normalize('NFC').toLocaleLowerCase('tr-TR');
const cx = (it: RawItem) => it.x + it.w / 2;

function median(values: number[], fallback: number): number {
  if (!values.length) return fallback;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function diffs(sorted: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < sorted.length; i++) out.push(Math.abs(sorted[i] - sorted[i - 1]));
  return out;
}

export function normalizeText(s: string): string {
  return s.normalize('NFC').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

interface Line {
  y: number;
  items: RawItem[];
  text: string;
}

/** Aynı taban çizgisindeki öğeleri (±tol) satırlara toplar; satırlar yukarıdan aşağı sıralıdır. */
export function groupLines(items: RawItem[], tol = 2): Line[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: Line[] = [];
  for (const it of sorted) {
    const line = lines.find((l) => Math.abs(l.y - it.y) <= tol);
    if (line) line.items.push(it);
    else lines.push({ y: it.y, items: [it], text: '' });
  }
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x);
    l.text = l.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
  }
  return lines.sort((a, b) => b.y - a.y);
}

function dayIndexOf(s: string): number {
  const t = lower(s.replace(/[^\p{L}]/gu, ''));
  return DAY_NAMES.findIndex((d) => lower(d) === t);
}

export function normalizeClassName(raw: string): string {
  let s = raw.replace(/\s+/g, '').replace(/^[:.\-]+/, '');
  s = s.replace(/^(\d{1,2})[-/.](\S)/, '$1$2');
  return s.toLocaleUpperCase('tr-TR');
}

const TIME_RE = /^(\d{1,2})[:.](\d{2})$/;
const TIME_RANGE_RE = /^(\d{1,2}[:.]\d{2})\s*[-–]\s*(\d{1,2}[:.]\d{2})$/;
const fmtTime = (s: string) => {
  const [h, m] = s.replace('.', ':').split(':');
  return `${h.padStart(2, '0')}:${m}`;
};

/** Alt tablodaki "S.No | Ders | Dersin Adı | Hs | Yer | Dersin Öğretmeni" satırlarını okur. */
export function parseLessonTable(items: RawItem[]): Lesson[] {
  const snoHeader = items.find((i) => /^S\.?\s?No$/i.test(i.str.trim()));
  if (!snoHeader) return [];
  const headerY = snoHeader.y;
  const hsHeader = items.find((i) => i.str.trim() === 'Hs' && Math.abs(i.y - headerY) < 6);
  const veliHeader = items.find((i) => /^Veli/.test(i.str.trim()) && Math.abs(i.y - headerY) < 8);
  const below = items.filter((i) => i.y < headerY - 4);
  const snoCx = cx(snoHeader);
  const rowsAnchors = below
    .filter((i) => /^\d{1,2}$/.test(i.str.trim()) && Math.abs(cx(i) - snoCx) < 16)
    .sort((a, b) => b.y - a.y);
  if (!rowsAnchors.length) return [];
  const spacing = median(diffs(rowsAnchors.map((r) => r.y)), 15);
  const maxDy = spacing * 0.6;

  const rows = rowsAnchors.map((a) => ({ anchor: a, items: [] as RawItem[] }));
  for (const it of below) {
    if (rowsAnchors.includes(it)) continue;
    let best = -1;
    let bestD = Infinity;
    rows.forEach((r, idx) => {
      const d = Math.abs(r.anchor.y - it.y);
      if (d < bestD) {
        bestD = d;
        best = idx;
      }
    });
    if (best >= 0 && bestD <= maxDy && it.x > rows[best].anchor.x) rows[best].items.push(it);
  }

  // Satır başına Hs, kod ve öğretmen sütunu konumları
  type Parsed = { anchor: RawItem; code?: RawItem; hs?: RawItem; after: RawItem[]; name: RawItem[] };
  const parsed: Parsed[] = rows.map((r) => {
    const sameLine = r.items.filter((i) => Math.abs(i.y - r.anchor.y) < 2).sort((a, b) => a.x - b.x);
    const code = sameLine[0];
    let hs: RawItem | undefined;
    if (hsHeader) {
      hs = r.items.find((i) => /^\d{1,2}$/.test(i.str.trim()) && Math.abs(cx(i) - cx(hsHeader)) < 14);
    }
    if (!hs) hs = sameLine.find((i) => i !== code && /^\d{1,2}$/.test(i.str.trim()));
    const nameEndX = hs ? hs.x : hsHeader ? hsHeader.x : Infinity;
    const name = r.items.filter((i) => i !== code && i !== hs && code && i.x >= code.x + code.w - 1 && i.x < nameEndX - 1);
    const after = r.items.filter(
      (i) => i !== hs && hs && i.x > hs.x + hs.w && (!veliHeader || i.x < veliHeader.x - 4),
    );
    return { anchor: r.anchor, code, hs, after, name };
  });

  // Öğretmen sütununun sol kenarı = satırlardaki "Hs sonrası ilk öğe"nin en sık görülen x'i
  const lefts = parsed.filter((p) => p.after.length).map((p) => Math.round(Math.min(...p.after.map((i) => i.x))));
  const freq = new Map<number, number>();
  for (const l of lefts) freq.set(l, (freq.get(l) || 0) + 1);
  let teacherLeft = Infinity;
  let bestCount = 0;
  for (const [x, c] of freq) if (c > bestCount || (c === bestCount && x < teacherLeft)) [teacherLeft, bestCount] = [x, c];

  const join = (arr: RawItem[]) =>
    normalizeText(
      [...arr]
        .sort((a, b) => (Math.abs(a.y - b.y) < 2 ? a.x - b.x : b.y - a.y))
        .map((i) => i.str)
        .join(' '),
    );

  return parsed
    .filter((p) => p.code)
    .map((p) => {
      const teacherItems = p.after.filter((i) => i.x >= teacherLeft - 2);
      const roomItems = p.after.filter((i) => i.x < teacherLeft - 2);
      const teacherText = join(teacherItems);
      return {
        no: Number(p.anchor.str.trim()),
        code: normalizeText(p.code!.str),
        name: join(p.name),
        hours: p.hs ? Number(p.hs.str.trim()) : 0,
        room: join(roomItems),
        teachers: teacherText
          .split(',')
          .map((t) => normalizeText(t))
          .filter(Boolean),
      };
    });
}

/** Tek bir PDF sayfasını şube programına dönüştürür. Program sayfası değilse null döner. */
export function parseSchedulePage(rawItems: RawItem[], sourceFile = '', page = 1): ClassSchedule | null {
  const items = rawItems
    .map((i) => ({ ...i, str: normalizeText(i.str) }))
    .filter((i) => i.str.length > 0);
  if (!items.length) return null;
  const lines = groupLines(items);

  // --- Başlık: Okul adı, Sınıf, toplam saat, sınıf öğretmeni ---
  let name = '';
  let classTeacher = '';
  let schoolName = '';
  let totalHours = 0;
  let date = '';
  for (const l of lines) {
    if (!schoolName && !name && /LİSESİ|OKULU|MÜDÜRLÜĞÜ/i.test(l.text) && !/MİLLİ EĞİTİM BAKANLIĞI/i.test(l.text) && !/tarihinde/i.test(l.text)) {
      schoolName = normalizeText(l.text);
    }
    const m = l.text.match(/Sınıf\s*:\s*(.+?)(?=\s+Toplam|\s+Sınıf\s+Öğretmeni|$)/i);
    if (m && !name) name = normalizeClassName(m[1]);
    const t = l.text.match(/Sınıf\s+Öğretmeni\s*:\s*(.+)$/i);
    if (t && !classTeacher) classTeacher = normalizeText(t[1]);
    const h = l.text.match(/Toplam\s+Ders\s+Saati\s*:\s*(\d+)/i);
    if (h && !totalHours) totalHours = Number(h[1]);
    const d = l.text.match(/(\d{1,2}[./]\d{1,2}[./]\d{4})\s*tarihinde/i);
    if (d && !date) date = d[1].replace(/\./g, '/');
  }
  if (!name) return null;

  // --- Ders saati sütun başlıkları: (1) ... (10) ---
  const headers = items
    .filter((i) => /^\(\d{1,2}\)$/.test(i.str))
    .map((i) => ({ index: Number(i.str.slice(1, -1)), cx: cx(i), y: i.y }))
    .sort((a, b) => a.index - b.index);
  if (headers.length < 4) return null;
  const headerY = median(headers.map((h) => h.y), headers[0].y);
  const colSpacing = median(diffs(headers.map((h) => h.cx)), 46);
  const gridLeft = headers[0].cx - colSpacing / 2;
  const gridRight = headers[headers.length - 1].cx + colSpacing / 2;
  const nearestCol = (x: number) => {
    let best = -1;
    let bestD = Infinity;
    headers.forEach((h, idx) => {
      const d = Math.abs(h.cx - x);
      if (d < bestD) [best, bestD] = [idx, d];
    });
    return bestD <= colSpacing * 0.55 ? best : -1;
  };

  // --- Saat satırları ---
  const timeItems = items.filter(
    (i) => i.y < headerY && i.y > headerY - 45 && (TIME_RE.test(i.str) || TIME_RANGE_RE.test(i.str)),
  );
  const periods: Period[] = headers.map((h) => {
    const def = DEFAULT_PERIODS.find((p) => p.index === h.index);
    return { index: h.index, start: def?.start ?? '', end: def?.end ?? '' };
  });
  const timeYs = [...new Set(timeItems.map((t) => Math.round(t.y)))].sort((a, b) => b - a);
  for (const t of timeItems) {
    const col = nearestCol(cx(t));
    if (col < 0) continue;
    const range = t.str.match(TIME_RANGE_RE);
    if (range) {
      periods[col].start = fmtTime(range[1]);
      periods[col].end = fmtTime(range[2]);
    } else if (Math.round(t.y) === timeYs[0]) periods[col].start = fmtTime(t.str);
    else periods[col].end = fmtTime(t.str);
  }
  const gridTop = timeItems.length ? Math.min(...timeItems.map((t) => t.y)) - 2 : headerY - 2;

  // --- Gün etiketleri ---
  const dayLabels = items
    .filter((i) => cx(i) < gridLeft && dayIndexOf(i.str) >= 0 && i.y < gridTop)
    .map((i) => ({ day: dayIndexOf(i.str), y: i.y }))
    .sort((a, b) => b.y - a.y);
  if (!dayLabels.length) return null;
  const rowH = median(diffs(dayLabels.map((d) => d.y)), 38);
  const gridBottom = dayLabels[dayLabels.length - 1].y - rowH * 0.6;

  // --- Alt ders tablosu (kod kümesi hücre satırlarını sınıflandırmak için de kullanılır) ---
  const lessons = parseLessonTable(items.filter((i) => i.y < gridBottom + 1));
  const lessonCodes = new Set(lessons.map((l) => l.code));

  // --- Izgara hücreleri ---
  const gridItems = items.filter(
    (i) =>
      i.y < gridTop &&
      i.y > gridBottom &&
      cx(i) > gridLeft &&
      cx(i) < gridRight &&
      dayIndexOf(i.str) < 0 &&
      !/tarihinde|Müdür|Bilgilerinizi/i.test(i.str),
  );
  const gridLines = groupLines(gridItems, 2);
  const isTeacherToken = (s: string) => /^[\p{Lu}]{1,4}\.\s?[\p{Lu}]/u.test(s) && !lessonCodes.has(s);
  const isCodeLine = (l: Line) => {
    let codes = 0;
    let teachers = 0;
    for (const it of l.items) {
      const parts = it.str.split(/[/,]/).map((p) => p.trim());
      if (parts.some((p) => lessonCodes.has(p))) codes++;
      else if (isTeacherToken(it.str)) teachers++;
      else codes += 0.5;
    }
    return codes > 0 && codes >= teachers;
  };

  // Kod satırı yeni bir gün satırı başlatır; altındaki satırlar (öğretmen vb.) ona bağlanır.
  const rows: Line[][] = [];
  for (const l of gridLines) {
    if (isCodeLine(l) || !rows.length) rows.push([l]);
    else rows[rows.length - 1].push(l);
  }

  const days = DAY_NAMES.slice(0, Math.max(5, Math.max(...dayLabels.map((d) => d.day)) + 1));
  const grid: CellEntry[][][] = days.map(() => headers.map(() => [] as CellEntry[]));

  for (const row of rows) {
    const meanY = row.reduce((s, l) => s + l.y, 0) / row.length;
    let label = dayLabels[0];
    for (const d of dayLabels) if (Math.abs(d.y - meanY) < Math.abs(label.y - meanY)) label = d;
    if (Math.abs(label.y - meanY) > rowH * 0.75) continue;
    const dayIdx = label.day;
    const [codeLine, ...rest] = row;
    const teacherAt = (col: number): string[] => {
      const out: string[] = [];
      for (const l of rest) for (const it of l.items) if (nearestCol(cx(it)) === col) out.push(it.str);
      return out;
    };
    for (const it of codeLine.items) {
      const col = nearestCol(cx(it));
      if (col < 0) continue;
      const codes = it.str.split(/\s*[/,]\s*/).filter(Boolean);
      const teachers = teacherAt(col)
        .join('/')
        .split(/\s*[/,]\s*/)
        .filter(Boolean);
      codes.forEach((code, k) => {
        grid[dayIdx][col].push({ code, teacher: teachers[k] ?? teachers[0] ?? '' });
      });
    }
  }

  const gradeMatch = name.match(/^(\d{1,2})/);
  return {
    name,
    grade: gradeMatch ? Number(gradeMatch[1]) : 0,
    classTeacher,
    schoolName: schoolName || undefined,
    totalHours,
    date,
    periods,
    days,
    grid,
    lessons,
    sourceFile,
    page,
  };
}

/** Öğretmen kısaltması (ör. "A.YLM", "D.KYL") ile tam adın ("AHMET YILMAZ", "Dr.AYŞE KAYA DEMİR") eşleşip eşleşmediği. */
export function abbrMatches(abbr: string, fullName: string): boolean {
  const A = abbr.toLocaleUpperCase('tr-TR').replace(/\s+/g, '');
  const dot = A.indexOf('.');
  if (dot <= 0) return false;
  const ini = A.slice(0, dot);
  const rest = A.slice(dot + 1);
  const words = fullName.toLocaleUpperCase('tr-TR').split(/[\s]+/).filter(Boolean);
  if (!words.length || !rest) return false;
  const stripped = words[0].replace(/^(DR|PROF|DOÇ)\./, '');
  if (words[0][0] !== ini[0] && stripped[0] !== ini[0]) return false;
  const subseq = (w: string) => {
    if (w[0] !== rest[0]) return false;
    let j = 0;
    for (const ch of w) if (ch === rest[j]) j++;
    return j >= rest.length;
  };
  return words.slice(1).some(subseq) || (words.length === 1 && subseq(stripped));
}

/** Hücredeki öğretmen kısaltması için ders tablosundan tam adı bulur. */
export function resolveTeacherName(cls: ClassSchedule, code: string, abbr: string): string {
  const lesson = cls.lessons.find((l) => l.code === code);
  if (!lesson || !lesson.teachers.length) return '';
  const hit = lesson.teachers.find((t) => abbrMatches(abbr, t));
  if (hit) return hit;
  return lesson.teachers.length === 1 ? lesson.teachers[0] : '';
}
