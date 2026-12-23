import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { analyze } from '../src/lib/analysis';
import { detectLunch, generateWindows, optimize } from '../src/lib/optimizer';
import { DEFAULT_PERIODS } from '../src/lib/parser';
import { parseDocument, type PdfDocLike } from '../src/lib/pdfText';
import { createReportMeta } from '../src/lib/constants';
import { buildSummary } from '../src/lib/summary';
import type { ClassSchedule, ClubProfile } from '../src/lib/types';

const P8 = DEFAULT_PERIODS.slice(0, 8);

/** codes: gün başına 8 dersin kodları ("" = boş). */
function mk(name: string, week: string[][], lessons: [string, string, string][]): ClassSchedule {
  return {
    name,
    grade: Number(name.match(/^\d+/)![0]),
    classTeacher: 'X',
    totalHours: 40,
    date: '01/01/2026',
    periods: P8,
    days: ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'],
    grid: week.map((d) => d.map((c) => (c ? [{ code: c, teacher: lessons.find((l) => l[0] === c)?.[2] ?? '' }] : []))),
    lessons: lessons.map(([code, nm, t], i) => ({ no: i + 1, code, name: nm, hours: 1, room: '', teachers: [t] })),
    sourceFile: 'test',
    page: 1,
  };
}

const LESSONS: [string, string, string][] = [
  ['MAT', 'MATEMATİK', 'A.MAT'],
  ['FİZ', 'FİZİK', 'B.FİZ'],
  ['TDE', 'TÜRK DİLİ VE EDEBİYATI', 'C.TDE'],
  ['BEDEN', 'BEDEN EĞİTİMİ VE SPOR', 'D.BED'],
  ['KAM1', 'KLASİK AHLAK METİNLERİ', 'A.MAT'],
  ['TAR', 'TARİH', 'E.TAR'],
];

const day = (s: string) => s.split(' ').map((c) => (c === '-' ? '' : c));
const week = (d: string) => Array.from({ length: 5 }, () => day(d));

const profile = (over: Partial<ClubProfile> = {}): ClubProfile => ({
  id: 't',
  name: 'Test',
  participants: [
    { className: '11A', members: 5, mandatory: true },
    { className: '11B', members: 3, mandatory: false },
  ],
  members: [],
  reportMeta: createReportMeta('Test'),
  protect: ['MAT', 'FIZ', 'KIM', 'BIY', 'HIDDEN'],
  modes: ['blok', 'sabah', 'ogleden_sonra', 'kayan', 'bolunmus'],
  slidingMin: 1,
  slidingMax: 8,
  criteria: ['hacim', 'ortalama'],
  mandatoryMinN: 1,
  deadHourMin: 1,
  days: [0],
  ...over,
});

describe('optimizer', () => {
  const A = mk('11A', week('MAT MAT TDE TDE KAM1 BEDEN BEDEN TAR'), LESSONS);
  const B = mk('11B', week('TDE TDE MAT MAT FİZ TAR TAR BEDEN'), LESSONS);
  const classes = [A, B];
  const an = analyze(classes);

  it('öğle arasını saatlerden bulur', () => {
    expect(detectLunch(P8)).toEqual({ start: '12:00', end: '12:45', afterPeriod: 5 });
  });

  it('gizli ders (mat öğretmeninin KAM1 dersi) korunur', () => {
    const cell = an.cells['11A'][0][4][0];
    expect(cell.isHiddenBranch).toBe(true);
    expect(cell.effectiveBranch).toBe('MAT');
  });

  it('ortalama katılımda 6–8. dersler (iki şube de tamamen serbest) en iyi blok', () => {
    const r = optimize(classes, an, profile({ criteria: ['ortalama'] }));
    expect(r.candidates.length).toBeGreaterThan(0);
    const best = r.candidates[0];
    expect(best.periods).toEqual([6, 7, 8]);
    expect(best.volume).toBe(24);
    expect(best.average).toBe(8);
    expect(best.details[0].blocked).toEqual([]);
  });

  it('zaman modları doğru pencere üretir', () => {
    const only = (modes: ClubProfile['modes']) => generateWindows(profile({ modes }), 8, 5, [0]);
    expect(only(['blok']).every((p) => p.sessions[0].length <= 2)).toBe(true);
    expect(only(['blok']).some((p) => p.sessions[0].join() === '5,6')).toBe(false);
    expect(only(['sabah']).every((p) => Math.max(...p.sessions.flat()) <= 5)).toBe(true);
    expect(only(['ogleden_sonra']).every((p) => Math.min(...p.sessions.flat()) >= 6)).toBe(true);
    const k = generateWindows(profile({ modes: ['kayan'], slidingMin: 3, slidingMax: 7 }), 8, 5, [0]);
    expect(k.every((p) => p.sessions[0].length >= 3 && p.sessions[0].length <= 7)).toBe(true);
    expect(k.some((p) => p.sessions[0].join() === '3,4,5,6,7')).toBe(true);
    expect(only(['bolunmus']).some((p) => p.sessions.length === 2 && p.sessions[0].join() === '1,2,3,4' && p.sessions[1].join() === '7,8')).toBe(true);
  });

  it('bölünmüş plan ölü saati atlar', () => {
    // 11A: 1–2 boş, 3–6 MAT, 7–8 boş -> 1–2 + 7–8
    const C = mk('11A', week('- - MAT MAT MAT MAT - -'), LESSONS);
    const r = optimize([C], analyze([C]), profile({ participants: [{ className: '11A', members: 4, mandatory: false }], modes: ['bolunmus'], criteria: ['ortalama'] }));
    expect(r.candidates[0].sessions).toEqual([[1, 2], [7, 8]]);
    expect(r.candidates[0].minAttendance).toBe(4);
  });

  it('zorunlu şube ve kapsam kısıtları filtreler', () => {
    const r = optimize(classes, an, profile({ criteria: ['hacim', 'kapsam', 'zorunlu'], mandatoryMinN: 2 }));
    for (const c of r.candidates) {
      expect(c.coveredClasses).toBe(2);
      expect(c.mandatoryMinAttended).toBeGreaterThanOrEqual(2);
    }
    expect(r.relaxed).toBe(false);
  });

  it('ölü saat engeli minimum katılımı garanti eder', () => {
    const r = optimize(classes, an, profile({ criteria: ['hacim', 'olu_saat'], deadHourMin: 8 }));
    for (const c of r.candidates) expect(c.minAttendance).toBeGreaterThanOrEqual(8);
  });

  it('izin kolaylığı beden/rehberlik saatlerini öne çıkarır', () => {
    const r = optimize(classes, an, profile({ modes: ['blok'], criteria: ['izin', 'ortalama'] }));
    expect(r.candidates[0].easeRatio).toBeGreaterThan(0.5);
  });

  it('kısıtlar her şeyi elerse gevşetilmiş liste döner', () => {
    const r = optimize(classes, an, profile({ criteria: ['hacim', 'olu_saat'], deadHourMin: 99 }));
    expect(r.relaxed).toBe(true);
    expect(r.candidates[0].violations).toContain('olu_saat');
  });

  it('özet metni emoji içermez ve dersleri listeler', () => {
    const r = optimize(classes, an, profile());
    const txt = buildSummary(r.candidates[0], profile(), r.totalMembers);
    expect(txt).toContain('Pazartesi');
    expect(txt).toContain('12:45');
    expect(txt).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

const SAMPLE_DIR = path.resolve(process.env.SAMPLE_PDFS_DIR || path.join(__dirname, '..', 'sample_pdfs'));
const files = fs.existsSync(SAMPLE_DIR) ? fs.readdirSync(SAMPLE_DIR).filter((f) => f.toLowerCase().endsWith('.pdf')) : [];

describe.skipIf(files.length === 0)('optimizer — gerçek programlar', () => {
  it('tüm şubelerle anlamlı öneri üretir', async () => {
    const classes: ClassSchedule[] = [];
    for (const f of files) {
      const doc = await getDocument({ data: new Uint8Array(fs.readFileSync(path.join(SAMPLE_DIR, f))), verbosity: 0 }).promise;
      classes.push(...(await parseDocument(doc as unknown as PdfDocLike, f)).classes);
      await doc.destroy();
    }
    const an = analyze(classes);
    const p = profile({
      participants: classes.slice(0, 6).map((c, i) => ({ className: c.name, members: 2 + i, mandatory: i === 0 })),
      days: [0, 1, 2, 3, 4],
      slidingMin: 2,
      slidingMax: 6,
      criteria: ['hacim', 'ortalama', 'kapsam'],
    });
    const r = optimize(classes, an, p);
    expect(r.evaluated).toBeGreaterThan(50);
    expect(r.candidates.length).toBeGreaterThan(0);
    const best = r.candidates[0];
    console.log('En iyi öneri:', best.dayName, best.sessions, 'skor', best.score, 'ort', best.average.toFixed(1));
    // Korunan derslerde olan şube asla "katılan" listesinde görünmez
    for (const c of r.candidates)
      for (const d of c.details)
        for (const b of d.blocked) expect(d.attending.some((a) => a.className === b.className)).toBe(false);
  });
});
