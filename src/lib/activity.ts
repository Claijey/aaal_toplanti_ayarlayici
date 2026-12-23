// Kulüp üye kadrosu (roster), toplu içe aktarma ve Faaliyet İzin Raporu motoru.
import { cellLabel, isProtected, periodRange, timeRange } from './optimizer';
import { normalizeClassName } from './parser';
import { DEFAULT_SCHOOL_NAME } from './constants';
import type {
  ActivityReportMeta,
  Analysis,
  Candidate,
  CellInfo,
  ClassSchedule,
  ClubMember,
  ClubProfile,
  Participant,
  Period,
  ProtectKey,
} from './types';

export interface BulkImportResult {
  added: ClubMember[];
  skipped: { line: string; reason: string }[];
}

export interface ActivityStudentRow {
  no: number;
  member: ClubMember;
  missingClass: boolean;
  excusedPeriods: number[];
  excusedPeriodsText: string;
  excusedLessonsText: string;
  excusedCodesText: string;
  blockedPeriods: number[];
  blockedLessonsText: string;
  blockedCodesText: string;
}

export interface ActivityPeriodAttendance {
  period: Period;
  excused: { member: ClubMember; code: string; name: string; easy: boolean }[];
  inClass: { member: ClubMember; code: string; name: string; label: string; hidden: boolean }[];
}

export interface ActivityReport {
  rows: ActivityStudentRow[];
  byPeriod: ActivityPeriodAttendance[];
  totalStudents: number;
  missingClassCount: number;
  totalExcusedHours: number;
  totalBlockedHours: number;
  programDate: string;
}

export function createMemberId(): string {
  return `mem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Türkçe başlık düzeni (tamamı büyük veya küçük yazılmış adları temizler). */
function cleanName(raw: string): string {
  return raw.normalize('NFC').replace(/\s+/g, ' ').trim();
}

function normalizeMemberClass(raw: string, knownSet: Set<string>): string {
  const cleaned = normalizeClassName(raw.replace(/[^\p{L}\d/.\-]/gu, ''));
  if (knownSet.has(cleaned)) return cleaned;
  // "11İ" vs "11I" toleransı: yalnızca tek bir eşleşme varsa onu al
  const ascii = cleaned.replace(/İ/g, 'I');
  for (const k of knownSet) {
    if (k.replace(/İ/g, 'I') === ascii) return k;
  }
  return cleaned;
}

function looksLikeClass(token: string): boolean {
  return /^\d{1,2}[-/.]?[A-Za-zÇĞİÖŞÜçğıöşü]{1,2}$/.test(token.trim());
}

function looksLikeStudentNo(token: string): boolean {
  return /^\d{1,6}$/.test(token.trim());
}

/**
 * WhatsApp veya düz metin listesinden toplu üye ayrıştırır.
 * Desteklenen örnekler:
 *   "Ali Yılmaz - 1425 - 11İ"
 *   "Ali Yılmaz, 1425, 11İ"
 *   "1425 - Ali Yılmaz - 11İ"
 *   "11İ - 1425 - Ali Yılmaz"
 *   "1. Ali Yılmaz 1425 11İ"
 */
export function parseBulkMembers(text: string, knownClasses: string[] = []): BulkImportResult {
  const knownSet = new Set(knownClasses.map((c) => c.toLocaleUpperCase('tr-TR')));
  const lines = text.split(/\r?\n/);
  const added: ClubMember[] = [];
  const skipped: { line: string; reason: string }[] = [];

  for (const orig of lines) {
    const line = orig
      .normalize('NFC')
      .replace(/^\s*(?:\d+[.)]\s*|[-*•]\s+)/, '')
      .trim();
    if (!line) continue;

    // 1) Ayraçlı biçim: -, –, —, ,, ;, tab, |
    const parts = line
      .split(/\s*(?:[–—|,;\t]|(?:\s-\s))\s*/)
      .map((p) => p.trim())
      .filter(Boolean);

    let fullName = '';
    let studentNo = '';
    let className = '';

    if (parts.length >= 3) {
      const clsIdx = parts.findIndex((p) => looksLikeClass(p));
      const noIdx = parts.findIndex((p, i) => i !== clsIdx && looksLikeStudentNo(p));
      if (clsIdx >= 0 && noIdx >= 0) {
        className = parts[clsIdx];
        studentNo = parts[noIdx];
        fullName = parts.filter((_, i) => i !== clsIdx && i !== noIdx).join(' ');
      } else {
        // Varsayılan sıra: Ad Soyad - No - Sınıf
        fullName = parts[0];
        studentNo = parts[1];
        className = parts[2];
      }
    } else if (parts.length === 2) {
      const clsIdx = parts.findIndex((p) => looksLikeClass(p));
      if (clsIdx >= 0) {
        className = parts[clsIdx];
        const rest = parts[1 - clsIdx];
        const m = rest.match(/^(.*?)\s+(\d{1,6})$/) || rest.match(/^(\d{1,6})\s+(.*)$/);
        if (m) {
          if (/^\d+$/.test(m[1])) {
            studentNo = m[1];
            fullName = m[2];
          } else {
            fullName = m[1];
            studentNo = m[2];
          }
        } else {
          fullName = rest;
        }
      }
    } else {
      // 2) Boşluklu serbest biçim: "Ali Yılmaz 1425 11İ"
      const tokens = line.split(/\s+/);
      if (tokens.length >= 3) {
        const last = tokens[tokens.length - 1];
        const prev = tokens[tokens.length - 2];
        if (looksLikeClass(last) && looksLikeStudentNo(prev)) {
          className = last;
          studentNo = prev;
          fullName = tokens.slice(0, -2).join(' ');
        } else if (looksLikeStudentNo(last) && looksLikeClass(prev)) {
          studentNo = last;
          className = prev;
          fullName = tokens.slice(0, -2).join(' ');
        } else if (looksLikeStudentNo(tokens[0]) && looksLikeClass(last)) {
          studentNo = tokens[0];
          className = last;
          fullName = tokens.slice(1, -1).join(' ');
        }
      }
    }

    fullName = cleanName(fullName);
    studentNo = studentNo.replace(/[^\d]/g, '');
    className = className ? normalizeMemberClass(className, knownSet) : '';

    if (!fullName || !className || !looksLikeClass(className)) {
      skipped.push({
        line: orig.trim(),
        reason: 'Ad Soyad - Okul No - Şube biçimi okunamadı',
      });
      continue;
    }

    added.push({
      id: createMemberId(),
      fullName,
      studentNo,
      className,
    });
  }

  return { added, skipped };
}

/** Üye listesindeki şube sayılarını Planla katılımcılarına senkronize eder (mandatory işaretlerini korur). */
export function syncParticipantsFromMembers(
  participants: Participant[],
  members: ClubMember[],
  knownClasses?: string[],
): Participant[] {
  const mandatoryMap = new Map(participants.map((p) => [p.className, p.mandatory]));
  const counts = new Map<string, number>();
  const allowed = knownClasses && knownClasses.length ? new Set(knownClasses) : null;

  for (const m of members) {
    const cls = m.className;
    if (allowed && !allowed.has(cls)) continue;
    counts.set(cls, (counts.get(cls) || 0) + 1);
  }

  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'tr', { numeric: true }))
    .map(([className, count]) => ({
      className,
      members: count,
      mandatory: mandatoryMap.get(className) ?? false,
    }));
}

/** Üye listesini sınıf ve okul numarasına göre sıralar. */
export function sortMembers(members: ClubMember[]): ClubMember[] {
  return [...members].sort(
    (a, b) =>
      a.className.localeCompare(b.className, 'tr', { numeric: true }) ||
      a.studentNo.localeCompare(b.studentNo, 'tr', { numeric: true }) ||
      a.fullName.localeCompare(b.fullName, 'tr'),
  );
}

/** [1, 2, 5, 6] -> "1, 2, 5, 6. dersler"; [4] -> "4. ders". */
export function formatPeriodNumbers(periods: number[]): string {
  if (!periods.length) return 'Yok';
  const sorted = [...periods].sort((a, b) => a - b);
  return sorted.length === 1 ? `${sorted[0]}. ders` : `${sorted.join(', ')}. dersler`;
}

/** Ardışık aynı dersleri gruplar: [{1,TDE},{2,TDE},{5,GÖRMÜZ},{6,GÖRMÜZ}] -> "1-2. TDE, 5-6. GÖRMÜZ". */
export function formatLessonRanges(entries: { periodIndex: number; label: string }[]): string {
  if (!entries.length) return 'Yok';
  const sorted = [...entries].sort((a, b) => a.periodIndex - b.periodIndex);
  const groups: { start: number; end: number; label: string }[] = [];
  for (const e of sorted) {
    const prev = groups[groups.length - 1];
    if (prev && prev.label === e.label && e.periodIndex === prev.end + 1) {
      prev.end = e.periodIndex;
    } else {
      groups.push({ start: e.periodIndex, end: e.periodIndex, label: e.label });
    }
  }
  return groups
    .map((g) => (g.start === g.end ? `${g.start}. ${g.label}` : `${g.start}-${g.end}. ${g.label}`))
    .join(', ');
}

function titleCaseLesson(raw: string): string {
  if (!raw) return '';
  return raw
    .normalize('NFC')
    .toLocaleLowerCase('tr-TR')
    .split(/\s+/)
    .map((w) => {
      if (w === 've' || w === 'ile') return w;
      return w
        .split('/')
        .map((seg) => (seg ? seg.charAt(0).toLocaleUpperCase('tr-TR') + seg.slice(1) : ''))
        .join('/');
    })
    .join(' ');
}

function lessonDisplayName(cell: CellInfo[]): string {
  if (!cell.length) return 'Boş ders';
  return cell
    .map((e) => {
      if (e.lessonName) return titleCaseLesson(e.lessonName);
      return e.code;
    })
    .join(' / ');
}

function lessonDisplayCode(cell: CellInfo[]): string {
  if (!cell.length) return 'Boş';
  return cell.map((e) => e.code).join('/');
}

/** Seçilen hafta içi gününe (0=Pazartesi) göre en yakın tarihi DD.MM.YYYY olarak önerir. */
export function suggestDateForWeekday(dayIndex: number, from: Date = new Date()): string {
  const jsTarget = (dayIndex + 1) % 7; // 0=Pzt -> 1, 4=Cum -> 5, 6=Paz -> 0
  const cur = from.getDay();
  const delta = (jsTarget - cur + 7) % 7;
  const target = new Date(from.getFullYear(), from.getMonth(), from.getDate() + delta);
  const dd = String(target.getDate()).padStart(2, '0');
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${target.getFullYear()}`;
}

/** Faaliyet Raporu Motoru: üye kadrosu × seçili toplantı planı × ders programı. */
export function buildActivityReport(
  candidate: Candidate,
  profile: ClubProfile,
  classes: ClassSchedule[],
  analysis: Analysis,
): ActivityReport {
  const byName = new Map(classes.map((c) => [c.name, c]));
  const protect = new Set<ProtectKey>(profile.protect);
  const sortedMembers = sortMembers(profile.members);

  let missingClassCount = 0;
  let totalExcusedHours = 0;
  let totalBlockedHours = 0;

  const byPeriodMap = new Map<number, ActivityPeriodAttendance>();
  for (const pIdx of candidate.periods) {
    const pObj = candidate.details.find((d) => d.period.index === pIdx)?.period ?? {
      index: pIdx,
      start: '',
      end: '',
    };
    byPeriodMap.set(pIdx, { period: pObj, excused: [], inClass: [] });
  }

  const rows: ActivityStudentRow[] = sortedMembers.map((member, idx) => {
    const cls = byName.get(member.className);
    if (!cls) {
      missingClassCount++;
      return {
        no: idx + 1,
        member,
        missingClass: true,
        excusedPeriods: [],
        excusedPeriodsText: 'Program yok',
        excusedLessonsText: 'Şube PDF yüklenmemiş',
        excusedCodesText: '—',
        blockedPeriods: [],
        blockedLessonsText: '—',
        blockedCodesText: '—',
      };
    }

    const excusedPeriods: number[] = [];
    const excusedNames: { periodIndex: number; label: string }[] = [];
    const excusedCodes: { periodIndex: number; label: string }[] = [];
    const blockedPeriods: number[] = [];
    const blockedNames: { periodIndex: number; label: string }[] = [];
    const blockedCodes: { periodIndex: number; label: string }[] = [];

    for (const pIdx of candidate.periods) {
      const col = cls.periods.findIndex((x) => x.index === pIdx);
      const cell: CellInfo[] = (col >= 0 && analysis.cells[cls.name]?.[candidate.day]?.[col]) || [];
      const blocked = cell.length > 0 && isProtected(cell, protect);
      const fullName = lessonDisplayName(cell);
      const shortCode = lessonDisplayCode(cell);
      const pBucket = byPeriodMap.get(pIdx)!;

      if (blocked) {
        const hasHidden = cell.some((e) => e.isHiddenBranch && protect.has('HIDDEN'));
        const lbl = cell.map(cellLabel).join('/');
        const fullLabel = hasHidden ? `${fullName} (${lbl})` : fullName;
        const codeLabel = hasHidden ? `${shortCode} (${lbl})` : shortCode;
        blockedPeriods.push(pIdx);
        blockedNames.push({ periodIndex: pIdx, label: fullLabel });
        blockedCodes.push({ periodIndex: pIdx, label: codeLabel });
        pBucket.inClass.push({
          member,
          code: shortCode,
          name: fullName,
          label: lbl,
          hidden: hasHidden,
        });
        totalBlockedHours++;
      } else {
        const easy = cell.length === 0 || cell.every((e) => e.category === 'BGMR');
        excusedPeriods.push(pIdx);
        excusedNames.push({ periodIndex: pIdx, label: fullName });
        excusedCodes.push({ periodIndex: pIdx, label: shortCode });
        pBucket.excused.push({ member, code: shortCode, name: fullName, easy });
        totalExcusedHours++;
      }
    }

    return {
      no: idx + 1,
      member,
      missingClass: false,
      excusedPeriods,
      excusedPeriodsText: formatPeriodNumbers(excusedPeriods),
      excusedLessonsText: formatLessonRanges(excusedNames),
      excusedCodesText: formatLessonRanges(excusedCodes),
      blockedPeriods,
      blockedLessonsText: formatLessonRanges(blockedNames),
      blockedCodesText: formatLessonRanges(blockedCodes),
    };
  });

  const programDate = classes.find((c) => c.date)?.date.replace(/\//g, '.') ?? '';
  return {
    rows,
    byPeriod: candidate.periods.map((p) => byPeriodMap.get(p)!),
    totalStudents: sortedMembers.length,
    missingClassCount,
    totalExcusedHours,
    totalBlockedHours,
    programDate,
  };
}

/** WhatsApp / idareye gönderim için emojisiz düzenli resmi metin üretir. */
export function buildActivitySummaryText(
  report: ActivityReport,
  meta: ActivityReportMeta,
  candidate: Candidate,
  clubName: string,
): string {
  const school = meta.schoolName.trim() || DEFAULT_SCHOOL_NAME;
  const dateText = meta.date.trim() || suggestDateForWeekday(candidate.day);
  const lines: string[] = [
    school,
    `${clubName} — Faaliyet İzin Listesi`,
    `Konu: ${meta.topic.trim() || `${clubName} Faaliyeti`}`,
    `Tarih: ${dateText} (${candidate.dayName})`,
    `Saat Aralığı: ${timeRange(candidate)} (${periodRange(candidate)})`,
    `Toplam Öğrenci: ${report.totalStudents}`,
    '',
    'ÖĞRENCİ BAZLI İZİN LİSTESİ:',
  ];

  for (const r of report.rows) {
    const noPart = r.member.studentNo ? ` (${r.member.studentNo})` : '';
    lines.push(`${r.no}. ${r.member.fullName}${noPart} - ${r.member.className}`);
    lines.push(`   İzinli: ${r.excusedPeriodsText} | Çıkacağı: ${r.excusedLessonsText}`);
    if (meta.includeBlockedColumn && r.blockedPeriods.length > 0) {
      lines.push(`   Sınıfta kalacağı (FKB/Mat): ${r.blockedLessonsText}`);
    }
  }

  lines.push('');
  lines.push('DERS BAZLI ÖZET:');
  for (const p of report.byPeriod) {
    const who = p.excused.length
      ? p.excused.map((e) => `${e.member.fullName} (${e.member.className})`).join(', ')
      : 'Yok';
    lines.push(`${p.period.index}. Ders (${p.period.start}–${p.period.end}) — ${p.excused.length} kişi: ${who}`);
  }

  if (meta.advisorName.trim() || meta.principalName.trim()) {
    lines.push('');
    if (meta.advisorName.trim()) lines.push(`Danışman Öğretmen: ${meta.advisorName.trim()}`);
    if (meta.principalName.trim()) lines.push(`${meta.principalTitle || 'Okul Müdürü'}: ${meta.principalName.trim()}`);
  }

  return lines.join('\n');
}
