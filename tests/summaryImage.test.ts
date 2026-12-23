import { describe, expect, it } from 'vitest';
import { analyze } from '../src/lib/analysis';
import { optimize } from '../src/lib/optimizer';
import { DEFAULT_PERIODS } from '../src/lib/parser';
import {
  buildMatrixData,
  buildPosterFileName,
  computePosterGeometry,
  layoutPillRows,
} from '../src/lib/summaryImage';
import { createReportMeta } from '../src/lib/constants';
import type { ClassSchedule, ClubProfile } from '../src/lib/types';

const P8 = DEFAULT_PERIODS.slice(0, 8);

const LESSONS: [string, string, string][] = [
  ['MAT', 'MATEMATİK', 'A.MAT'],
  ['SÇMAT6', 'SEÇMELİ MATEMATİK', 'A.MAT'],
  ['PTU2', 'PROJE TASARIMI VE UYGULAMALARI', 'B.FİZ'],
  ['FİZ', 'FİZİK', 'B.FİZ'],
  ['TDE', 'TÜRK DİLİ VE EDEBİYATI', 'C.TDE'],
  ['BEDEN2', 'BEDEN EĞİTİMİ VE SPOR', 'D.BED'],
];

function mkClass(name: string, row: string[]): ClassSchedule {
  return {
    name,
    grade: Number(name.match(/^\d+/)![0]),
    classTeacher: 'X',
    totalHours: 40,
    date: '21/12/2026',
    periods: P8,
    days: ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'],
    grid: Array.from({ length: 5 }, () =>
      row.map((code) => (code ? [{ code, teacher: LESSONS.find((l) => l[0] === code)?.[2] ?? '' }] : [])),
    ),
    lessons: LESSONS.map(([code, nm, t], i) => ({ no: i + 1, code, name: nm, hours: 1, room: '', teachers: [t] })),
    sourceFile: 'test.pdf',
    page: 1,
  };
}

describe('summaryImage helpers', () => {
  it('Türkçe karakterleri güvenli PNG dosya adına çevirir', () => {
    expect(buildPosterFileName('İklim & Çevre Kulübü', 'Çarşamba', '12:45–15:05')).toBe(
      'iklim_cevre_kulubu_carsamba_12_45_15_05.png',
    );
    expect(buildPosterFileName('Genel Kulüp', 'Öğle Arası', '12:00-12:45')).toBe(
      'genel_kulup_ogle_arasi_12_00_12_45.png',
    );
  });

  it('pill genişliklerine göre satır kaydırma yapar', () => {
    const items = [
      { id: 1, width: 100 },
      { id: 2, width: 100 },
      { id: 3, width: 90 },
      { id: 4, width: 220 },
    ];
    const rows = layoutPillRows(items, 220, 10);
    expect(rows.map((r) => r.map((x) => x.id))).toEqual([[1, 2], [3], [4]]);
  });

  it('2D matris katılan, kolay izin, korunan, gizli ve dilim dışı hücreleri doğru ayırır', () => {
    const c1 = mkClass('10H', ['TDE', 'BEDEN2', 'PTU2', 'SÇMAT6', 'TDE', 'TDE', 'BEDEN2', 'TDE']);
    const c2 = mkClass('11İ', ['FİZ', 'TDE', 'TDE', 'TDE', 'TDE', 'BEDEN2', 'TDE', 'MAT']);
    const classes = [c1, c2];
    const an = analyze(classes);
    const profile: ClubProfile = {
      id: 'p1',
      name: 'Girişimcilik Kulübü',
      participants: [
        { className: '10H', members: 3, mandatory: true },
        { className: '11İ', members: 2, mandatory: false },
      ],
      members: [],
      reportMeta: createReportMeta('Girişimcilik Kulübü'),
      protect: ['MAT', 'FIZ', 'KIM', 'BIY', 'HIDDEN'],
      modes: ['kayan'],
      slidingMin: 6,
      slidingMax: 6,
      criteria: ['hacim'],
      mandatoryMinN: 1,
      deadHourMin: 1,
      days: [0],
    };
    const res = optimize(classes, an, profile);
    const cand = res.candidates.find((c) => c.periods.join(',') === '1,2,3,4,5,6') ?? res.candidates[0];
    const m = buildMatrixData(cand, profile, classes, an, res.lunch);

    expect(m.rows.map((r) => r.className)).toEqual(['10H', '11İ']);
    expect(m.hasHidden).toBe(true);
    expect(m.lunchAfterPeriod).toBe(5);
    expect(m.programDate).toBe('21.12.2026');

    const row10H = m.rows[0].cells;
    expect(row10H[0]).toMatchObject({ status: 'attending', code: 'TDE', easy: false });
    expect(row10H[1]).toMatchObject({ status: 'attending', code: 'BEDEN2', easy: true });
    expect(row10H[2]).toMatchObject({ status: 'protected', code: 'PTU2', subLabel: 'Gizli Fiz', hidden: true });
    expect(row10H[3]).toMatchObject({ status: 'protected', code: 'SÇMAT6', subLabel: 'Mat', hidden: false });
    // 7. ve 8. ders dilim dışıysa tamamen nötr/boş olmalı
    if (!cand.periods.includes(7)) expect(row10H[6].status).toBe('outside');
    if (!cand.periods.includes(8)) expect(row10H[7].status).toBe('outside');
    // Toplamlar tutarlı
    expect(m.periods[0].attendees).toBe(3); // 11İ FİZ dersinde
    expect(m.periods[1].attendees).toBe(5); // ikisi de katılıyor
  });

  it('poster yüksekliği 1–14 şube için 1080×1220–1450 dengeli oranında kalır', () => {
    for (const n of [1, 4, 6, 8, 12, 14]) {
      const g = computePosterGeometry(n);
      expect(g.posterH, `${n} şube`).toBeGreaterThanOrEqual(1220);
      expect(g.posterH, `${n} şube`).toBeLessThanOrEqual(1450);
    }
  });
});
