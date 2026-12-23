import { describe, expect, it } from 'vitest';
import {
  buildActivityReport,
  buildActivitySummaryText,
  formatLessonRanges,
  formatPeriodNumbers,
  parseBulkMembers,
  suggestDateForWeekday,
  syncParticipantsFromMembers,
} from '../src/lib/activity';
import { analyze } from '../src/lib/analysis';
import { createReportMeta } from '../src/lib/constants';
import { optimize } from '../src/lib/optimizer';
import { DEFAULT_PERIODS } from '../src/lib/parser';
import { migrateProfile } from '../src/lib/storage';
import type { ClassSchedule, ClubProfile } from '../src/lib/types';

const P8 = DEFAULT_PERIODS.slice(0, 8);

const LESSONS: [string, string, string][] = [
  ['TDE', 'TÜRK DİLİ VE EDEBİYATI', 'C.TDE'],
  ['SEÇKİM', 'SEÇMELİ KİMYA', 'M.KİM'],
  ['GÖRMÜZ', 'GÖRSEL SANATLAR/MÜZİK', 'N.GÖR'],
  ['PTU2', 'PROJE TASARIMI VE UYGULAMALARI', 'F.FİZ'],
  ['FİZ', 'FİZİK', 'F.FİZ'],
];

function mkClass(name: string, row: string[]): ClassSchedule {
  return {
    name,
    grade: Number(name.match(/^\d+/)![0]),
    classTeacher: 'Ö.X',
    schoolName: 'ANKARA ATATÜRK ANADOLU LİSESİ MÜDÜRLÜĞÜ',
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

describe('activity roster & report engine', () => {
  it('toplu yapıştırmadan çeşitli biçimleri ayrıştırır ve Türkçe şubeleri eşleştirir', () => {
    const raw = [
      '1. Ali Yılmaz - 1425 - 11i',
      'Zeynep Kaya, 1034, 10H',
      '1280 - Emre Demir - 11M',
      '• Ayşe Çelik 901 10H',
      'geçersiz satır',
    ].join('\n');
    const res = parseBulkMembers(raw, ['10H', '11İ', '11M']);
    expect(res.added).toHaveLength(4);
    expect(res.skipped).toHaveLength(1);
    expect(res.added[0]).toMatchObject({ fullName: 'Ali Yılmaz', studentNo: '1425', className: '11İ' });
    expect(res.added[1]).toMatchObject({ fullName: 'Zeynep Kaya', studentNo: '1034', className: '10H' });
    expect(res.added[2]).toMatchObject({ fullName: 'Emre Demir', studentNo: '1280', className: '11M' });
    expect(res.added[3]).toMatchObject({ fullName: 'Ayşe Çelik', studentNo: '901', className: '10H' });
  });

  it('kadro senkronizasyonu şube sayılarını günceller ve zorunlu işaretini korur', () => {
    const next = syncParticipantsFromMembers(
      [
        { className: '10H', members: 1, mandatory: true },
        { className: '9A', members: 5, mandatory: false },
      ],
      [
        { id: '1', fullName: 'A', studentNo: '1', className: '10H' },
        { id: '2', fullName: 'B', studentNo: '2', className: '10H' },
        { id: '3', fullName: 'C', studentNo: '3', className: '10H' },
        { id: '4', fullName: 'D', studentNo: '4', className: '11İ' },
      ],
      ['10H', '11İ'],
    );
    expect(next).toEqual([
      { className: '10H', members: 3, mandatory: true },
      { className: '11İ', members: 1, mandatory: false },
    ]);
  });

  it('ardışık aynı dersleri akıllıca gruplar', () => {
    expect(formatPeriodNumbers([1, 2, 5, 6])).toBe('1, 2, 5, 6. dersler');
    expect(formatPeriodNumbers([4])).toBe('4. ders');
    expect(
      formatLessonRanges([
        { periodIndex: 1, label: 'TDE' },
        { periodIndex: 2, label: 'TDE' },
        { periodIndex: 5, label: 'GÖRMÜZ' },
        { periodIndex: 6, label: 'GÖRMÜZ' },
      ]),
    ).toBe('1-2. TDE, 5-6. GÖRMÜZ');
  });

  it('faaliyet raporu öğrenci ve ders bazlı izin/sınıfta kalma listelerini doğru üretir', () => {
    const c1 = mkClass('11İ', ['TDE', 'TDE', 'SEÇKİM', 'SEÇKİM', 'GÖRMÜZ', 'GÖRMÜZ', 'TDE', 'TDE']);
    const c2 = mkClass('10H', ['PTU2', 'TDE', 'TDE', 'TDE', 'FİZ', 'FİZ', 'GÖRMÜZ', 'GÖRMÜZ']);
    const classes = [c1, c2];
    const an = analyze(classes);
    const profile: ClubProfile = {
      id: 'g',
      name: 'Girişimcilik',
      participants: [
        { className: '10H', members: 1, mandatory: false },
        { className: '11İ', members: 1, mandatory: true },
      ],
      members: [
        { id: 'm1', fullName: 'Ali Yılmaz', studentNo: '1425', className: '11İ' },
        { id: 'm2', fullName: 'Zeynep Kaya', studentNo: '1034', className: '10H' },
        { id: 'm3', fullName: 'Can Eksik', studentNo: '500', className: '12Z' },
      ],
      reportMeta: {
        ...createReportMeta('Girişimcilik', 'ANKARA ATATÜRK ANADOLU LİSESİ MÜDÜRLÜĞÜ'),
        advisorName: 'Ahmet Öğrt.',
        includeBlockedColumn: true,
      },
      protect: ['MAT', 'FIZ', 'KIM', 'BIY', 'HIDDEN'],
      modes: ['kayan'],
      slidingMin: 6,
      slidingMax: 6,
      criteria: ['hacim'],
      mandatoryMinN: 1,
      deadHourMin: 1,
      days: [0],
    };

    const opt = optimize(classes, an, profile);
    const cand = opt.candidates.find((c) => c.periods.join(',') === '1,2,3,4,5,6')!;
    const rep = buildActivityReport(cand, profile, classes, an);

    expect(rep.totalStudents).toBe(3);
    expect(rep.missingClassCount).toBe(1);

    const ali = rep.rows.find((r) => r.member.studentNo === '1425')!;
    expect(ali.excusedPeriods).toEqual([1, 2, 5, 6]);
    expect(ali.excusedPeriodsText).toBe('1, 2, 5, 6. dersler');
    expect(ali.excusedCodesText).toBe('1-2. TDE, 5-6. GÖRMÜZ');
    expect(ali.excusedLessonsText).toContain('1-2. Türk Dili ve Edebiyatı');
    expect(ali.blockedPeriods).toEqual([3, 4]);
    expect(ali.blockedLessonsText).toContain('3-4. Seçmeli Kimya');

    const zeynep = rep.rows.find((r) => r.member.studentNo === '1034')!;
    expect(zeynep.blockedPeriods).toEqual([1, 5, 6]);
    expect(zeynep.blockedLessonsText).toContain('Gizli Fizik');

    // Ders bazlı yoklama
    expect(rep.byPeriod[0].excused.map((e) => e.member.fullName)).toEqual(['Ali Yılmaz']);
    expect(rep.byPeriod[0].inClass.map((e) => e.member.fullName)).toEqual(['Zeynep Kaya']);

    // Resmi metin emojisiz olmalı
    const txt = buildActivitySummaryText(rep, profile.reportMeta, cand, profile.name);
    expect(txt).toContain('ANKARA ATATÜRK ANADOLU LİSESİ MÜDÜRLÜĞÜ');
    expect(txt).toContain('1, 2, 5, 6. dersler');
    expect(txt).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('seçilen güne göre GG.AA.YYYY tarih önerir', () => {
    // 2026-12-23 Çarşamba (dayIndex 2)
    const wed = new Date(2026, 11, 23);
    expect(suggestDateForWeekday(2, wed)).toBe('23.12.2026');
    expect(suggestDateForWeekday(3, wed)).toBe('24.12.2026');
    expect(suggestDateForWeekday(0, wed)).toBe('28.12.2026');
  });

  it('eski localStorage profillerini güvenle migrate eder', () => {
    const migrated = migrateProfile({
      id: 'legacy_1',
      name: 'Eski Kulüp',
      participants: [{ className: '11A', members: 4, mandatory: true }],
    });
    expect(migrated.id).toBe('legacy_1');
    expect(migrated.participants).toHaveLength(1);
    expect(migrated.members).toEqual([]);
    expect(migrated.autoSyncRoster).toBe(false);
    expect(migrated.reportMeta.principalTitle).toBe('Okul Müdürü');
    expect(migrated.reportMeta.includeBlockedColumn).toBe(true);
  });
});
