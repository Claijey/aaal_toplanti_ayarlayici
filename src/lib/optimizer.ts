// Çoklu seçimli toplantı optimizasyon motoru.
// Model: kulüp toplantısı seçilen gün ve ders saatlerinde yapılır; bir şubenin üyeleri yalnızca
// o saatteki dersleri "korunan" değilse katılır (aksi halde derste kalır = FKB/korunan listesi).
import { CATEGORY_LABEL, SCI_LABEL } from './categories';
import type {
  Analysis,
  Candidate,
  CellInfo,
  ClassSchedule,
  ClubProfile,
  CriterionKey,
  ModeKey,
  OptimizeResult,
  Period,
  PeriodDetail,
  ProtectKey,
} from './types';
import { DAY_NAMES, DEFAULT_PERIODS } from './parser';

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** Öğle arası: ardışık iki ders arasındaki ≥30 dk boşluk. */
export function detectLunch(periods: Period[]): { start: string; end: string; afterPeriod: number } | null {
  for (let i = 0; i + 1 < periods.length; i++) {
    const a = periods[i];
    const b = periods[i + 1];
    if (!a.end || !b.start) continue;
    if (toMin(b.start) - toMin(a.end) >= 30) return { start: a.end, end: b.start, afterPeriod: a.index };
  }
  return null;
}

export function isProtected(cell: CellInfo[], protect: Set<ProtectKey>): boolean {
  return cell.some((e) => {
    if (e.isHiddenBranch) return protect.has('HIDDEN');
    return protect.has(e.category);
  });
}

export function cellLabel(e: CellInfo): string {
  if (e.isHiddenBranch && e.effectiveBranch) return `Gizli ${SCI_LABEL[e.effectiveBranch]}`;
  return CATEGORY_LABEL[e.category];
}

/** Aynı (gün, ders seti) için hangi zaman modlarının bu adayı ürettiği. */
interface Proto {
  day: number;
  sessions: number[][];
  modes: Set<ModeKey>;
}

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export function generateWindows(
  profile: ClubProfile,
  maxPeriod: number,
  lunchAfter: number | null,
  days: number[],
): Proto[] {
  const protos = new Map<string, Proto>();
  const add = (day: number, sessions: number[][], mode: ModeKey) => {
    const key = `${day}|${sessions.map((s) => s.join(',')).join('+')}`;
    const p = protos.get(key);
    if (p) p.modes.add(mode);
    else protos.set(key, { day, sessions, modes: new Set([mode]) });
  };
  const morningEnd = lunchAfter ?? Math.min(5, maxPeriod);
  const crossesLunch = (a: number, b: number) => lunchAfter !== null && a <= lunchAfter && b > lunchAfter;
  const modes = new Set(profile.modes);
  const minL = Math.max(1, Math.min(profile.slidingMin, profile.slidingMax));
  const maxL = Math.max(minL, profile.slidingMax);

  for (const day of days) {
    for (let a = 1; a <= maxPeriod; a++) {
      for (let b = a; b <= maxPeriod; b++) {
        const len = b - a + 1;
        const s = [range(a, b)];
        if (modes.has('blok') && len <= 2 && !crossesLunch(a, b)) add(day, s, 'blok');
        if (modes.has('sabah') && b <= morningEnd) add(day, s, 'sabah');
        if (modes.has('ogleden_sonra') && a > morningEnd) add(day, s, 'ogleden_sonra');
        if (modes.has('kayan') && len >= minL && len <= maxL) add(day, s, 'kayan');
      }
    }
    if (modes.has('bolunmus')) {
      for (let a1 = 1; a1 <= maxPeriod; a1++)
        for (let a2 = a1; a2 <= maxPeriod; a2++)
          for (let b1 = a2 + 2; b1 <= maxPeriod; b1++)
            for (let b2 = b1; b2 <= maxPeriod; b2++) {
              const total = a2 - a1 + 1 + (b2 - b1 + 1);
              if (total >= Math.max(2, minL) && total <= maxL) add(day, [range(a1, a2), range(b1, b2)], 'bolunmus');
            }
    }
  }
  return [...protos.values()];
}

interface ClassDay {
  cls: ClassSchedule;
  members: number;
  mandatory: boolean;
}

export function optimize(classesAll: ClassSchedule[], analysis: Analysis, profile: ClubProfile): OptimizeResult {
  const byName = new Map(classesAll.map((c) => [c.name, c]));
  const parts: ClassDay[] = profile.participants
    .filter((p) => byName.has(p.className) && p.members > 0)
    .map((p) => ({ cls: byName.get(p.className)!, members: p.members, mandatory: p.mandatory }));
  const totalMembers = parts.reduce((s, p) => s + p.members, 0);

  const periodsRef = parts[0]?.cls.periods ?? classesAll[0]?.periods ?? DEFAULT_PERIODS.slice(0, 8);
  const lunch = detectLunch(periodsRef);
  if (!parts.length) return { candidates: [], relaxed: false, totalMembers, lunch, evaluated: 0 };

  // En az standart 8 derslik günü kapsa; boş 9-10. sütunları yalnızca doluysa ekle.
  let maxPeriod = Math.min(8, periodsRef.length);
  for (const p of parts)
    p.cls.grid.forEach((day) =>
      day.forEach((cell, idx) => {
        if (cell.length) maxPeriod = Math.max(maxPeriod, p.cls.periods[idx]?.index ?? idx + 1);
      }),
    );
  maxPeriod = Math.max(1, Math.min(maxPeriod, periodsRef.length));

  const days = (profile.days.length ? profile.days : [0, 1, 2, 3, 4]).filter((d) => d < 7);
  const protect = new Set(profile.protect);
  const crit = new Set<CriterionKey>(profile.criteria);
  const protos = generateWindows(profile, maxPeriod, lunch?.afterPeriod ?? null, days);

  // Gün x ders x şube durum ön belleği
  const detailCache = new Map<string, PeriodDetail>();
  const periodDetail = (day: number, pIdx: number): PeriodDetail => {
    const key = `${day}|${pIdx}`;
    const hit = detailCache.get(key);
    if (hit) return hit;
    const period = periodsRef.find((p) => p.index === pIdx) ?? { index: pIdx, start: '', end: '' };
    const d: PeriodDetail = { period, attendees: 0, attending: [], blocked: [] };
    for (const p of parts) {
      const col = p.cls.periods.findIndex((x) => x.index === pIdx);
      const cell: CellInfo[] = (col >= 0 && analysis.cells[p.cls.name]?.[day]?.[col]) || [];
      const code = cell.map((e) => e.code).join('/');
      if (cell.length && isProtected(cell, protect)) {
        d.blocked.push({
          className: p.cls.name,
          members: p.members,
          code,
          label: cell.map(cellLabel).join('/'),
          hidden: cell.some((e) => e.isHiddenBranch),
        });
      } else {
        const easy = !cell.length || cell.every((e) => e.category === 'BGMR');
        d.attending.push({
          className: p.cls.name,
          members: p.members,
          code: code || 'Boş',
          label: cell.length ? cell.map(cellLabel).join('/') : 'Ders yok',
          easy,
        });
        d.attendees += p.members;
      }
    }
    detailCache.set(key, d);
    return d;
  };

  const all: Candidate[] = [];
  for (const proto of protos) {
    const periods = proto.sessions.flat();
    const details = periods.map((p) => periodDetail(proto.day, p));
    const volume = details.reduce((s, d) => s + d.attendees, 0);
    if (volume === 0) continue;

    // Bölünmüş planda aradaki saatler gerçekten "ölü" olmalı
    if (proto.sessions.length === 2) {
      const gap = range(proto.sessions[0][proto.sessions[0].length - 1] + 1, proto.sessions[1][0] - 1);
      const gapAvg = gap.reduce((s, p) => s + periodDetail(proto.day, p).attendees, 0) / gap.length;
      if (gapAvg >= volume / periods.length) {
        proto.modes.delete('bolunmus');
        if (!proto.modes.size) continue;
      }
    }

    const perClass = new Map<string, number>();
    let easy = 0;
    for (const d of details)
      for (const a of d.attending) {
        perClass.set(a.className, (perClass.get(a.className) || 0) + 1);
        if (a.easy) easy += a.members;
      }
    const mandatoryParts = parts.filter((p) => p.mandatory);
    const mandatoryMinAttended = mandatoryParts.length
      ? Math.min(...mandatoryParts.map((p) => perClass.get(p.cls.name) || 0))
      : periods.length;
    const minAttendance = Math.min(...details.map((d) => d.attendees));
    const violations: CriterionKey[] = [];
    if (crit.has('kapsam') && perClass.size < parts.length) violations.push('kapsam');
    if (crit.has('zorunlu') && mandatoryParts.length && mandatoryMinAttended < profile.mandatoryMinN)
      violations.push('zorunlu');
    if (crit.has('olu_saat') && minAttendance < profile.deadHourMin) violations.push('olu_saat');

    all.push({
      key: `${proto.day}|${proto.sessions.map((s) => s.join(',')).join('+')}`,
      day: proto.day,
      dayName: DAY_NAMES[proto.day],
      sessions: proto.sessions,
      periods,
      modes: [...proto.modes],
      details,
      volume,
      average: volume / periods.length,
      minAttendance,
      coveredClasses: perClass.size,
      totalClasses: parts.length,
      mandatoryOk: !mandatoryParts.length || mandatoryMinAttended >= profile.mandatoryMinN,
      mandatoryMinAttended,
      easeRatio: volume ? easy / volume : 0,
      violations,
      score: 0,
    });
  }

  // Puanlama: seçili hedefler aday kümesindeki en iyiye göre normalize edilir (0–100)
  const objectives: [CriterionKey, number][] = [];
  if (crit.has('hacim')) objectives.push(['hacim', 1]);
  if (crit.has('ortalama')) objectives.push(['ortalama', 1]);
  if (crit.has('izin')) objectives.push(['izin', 0.5]);
  if (!objectives.some(([k]) => k === 'hacim' || k === 'ortalama')) objectives.push(['hacim', 1]);
  const maxVol = Math.max(1, ...all.map((c) => c.volume));
  const maxAvg = Math.max(1, ...all.map((c) => c.average));
  const wSum = objectives.reduce((s, [, w]) => s + w, 0);
  for (const c of all) {
    let s = 0;
    for (const [k, w] of objectives) {
      if (k === 'hacim') s += (w * c.volume) / maxVol;
      else if (k === 'ortalama') s += (w * c.average) / maxAvg;
      else if (k === 'izin') s += w * c.easeRatio;
    }
    c.score = Math.round((s / wSum) * 1000) / 10;
  }

  const sorter = (a: Candidate, b: Candidate) =>
    b.score - a.score ||
    b.volume - a.volume ||
    b.average - a.average ||
    a.periods.length - b.periods.length ||
    a.day - b.day ||
    a.periods[0] - b.periods[0];
  const valid = all.filter((c) => c.violations.length === 0).sort(sorter);
  const relaxed = valid.length === 0 && all.length > 0;
  const candidates = (relaxed ? [...all].sort((a, b) => a.violations.length - b.violations.length || sorter(a, b)) : valid).slice(0, 60);
  return { candidates, relaxed, totalMembers, lunch, evaluated: all.length };
}

export function timeRange(c: Candidate): string {
  return c.sessions
    .map((s) => {
      const a = c.details.find((d) => d.period.index === s[0])!.period;
      const b = c.details.find((d) => d.period.index === s[s.length - 1])!.period;
      return `${a.start}–${b.end}`;
    })
    .join(' + ');
}

export function periodRange(c: Candidate): string {
  return c.sessions.map((s) => (s.length === 1 ? `${s[0]}` : `${s[0]}–${s[s.length - 1]}`)).join(' + ') + '. ders';
}
