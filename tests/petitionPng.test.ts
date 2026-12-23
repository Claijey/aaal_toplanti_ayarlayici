import { describe, expect, it } from 'vitest';
import { buildActivityReport } from '../src/lib/activity';
import { analyze } from '../src/lib/analysis';
import { createReportMeta } from '../src/lib/constants';
import { buildDocxFileName, buildDocxTemplateData } from '../src/lib/docxEngine';
import { optimize } from '../src/lib/optimizer';
import { DEFAULT_PERIODS } from '../src/lib/parser';
import {
  buildAddresseeLine,
  buildPetitionPngFileName,
  computePetitionHeight,
  PETITION_COLS,
  PETITION_MIN_H,
  PETITION_W,
} from '../src/lib/petitionPng';
import type { ClassSchedule, ClubProfile } from '../src/lib/types';

const P8 = DEFAULT_PERIODS.slice(0, 8);
const LESSONS: [string, string, string][] = [
  ['BEDEN2', 'BEDEN EĞİTİMİ VE SPOR', 'B.BED'],
  ['TDE', 'TÜRK DİLİ VE EDEBİYATI', 'C.TDE'],
  ['FEL', 'FELSEFE', 'T.FEL'],
  ['SEÇKİM', 'SEÇMELİ KİMYA', 'M.KİM'],
];

function mkClass(name: string, row: string[]): ClassSchedule {
  return {
    name,
    grade: Number(name.match(/^\d+/)![0]),
    classTeacher: 'X',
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

describe('official A4 petition PNG helpers', () => {
  it('dosya adı DOCX ile birebir aynı GG-AA-YYYY şemasını kullanır', () => {
    expect(buildPetitionPngFileName('29.12.2026')).toBe('Faaliyet_Raporu_29-12-2026.png');
    expect(buildPetitionPngFileName('29.12.2026')).toBe(
      buildDocxFileName('29.12.2026').replace(/\.docx$/, '.png'),
    );
  });

  it('hitap satırını okul adından doğru türetir', () => {
    expect(buildAddresseeLine('Atatürk Anadolu Lisesi Müdürlüğü')).toBe(
      'ATATÜRK ANADOLU LİSESİ MÜDÜRLÜĞÜNE',
    );
    expect(buildAddresseeLine('ANKARA ATATÜRK ANADOLU LİSESİ MÜDÜRLÜĞÜ')).toBe(
      'ATATÜRK ANADOLU LİSESİ MÜDÜRLÜĞÜNE',
    );
    expect(buildAddresseeLine('Örnek Anadolu Lisesi Müdürlüğü')).toBe(
      'ÖRNEK ANADOLU LİSESİ MÜDÜRLÜĞÜNE',
    );
  });

  it('tablo sütunları toplamı kenar boşlukları sonrası tam 1020px ve yükseklik min A4 (1754px)', () => {
    const sum = PETITION_COLS.reduce((s, c) => s + c.width, 0);
    expect(sum).toBe(PETITION_W - 110 * 2);
    expect(computePetitionHeight(1200)).toBe(PETITION_MIN_H);
    expect(computePetitionHeight(2100)).toBe(2200);
  });

  it('DOCX ve PNG tek kaynaktan (buildDocxTemplateData) sade içerik üretir', () => {
    const c = mkClass('11A', ['BEDEN2', 'BEDEN2', 'TDE', 'TDE', 'FEL', 'FEL', 'SEÇKİM', 'SEÇKİM']);
    const an = analyze([c]);
    const p: ClubProfile = {
      id: 'p',
      name: 'Girişimcilik Kulübü',
      participants: [{ className: '11A', members: 1, mandatory: true }],
      members: [{ id: '1', fullName: 'Deniz Şahin', studentNo: '1425', className: '11A' }],
      reportMeta: {
        ...createReportMeta('Girişimcilik Kulübü', 'Atatürk Anadolu Lisesi Müdürlüğü'),
        date: '29.12.2026',
        dateInHeader: false,
      },
      protect: ['MAT', 'FIZ', 'KIM', 'BIY', 'HIDDEN'],
      modes: ['kayan'],
      slidingMin: 6,
      slidingMax: 6,
      criteria: ['hacim'],
      mandatoryMinN: 1,
      deadHourMin: 1,
      days: [1],
    };
    const cand = optimize([c], an, p).candidates.find((x) => x.periods.join(',') === '1,2,3,4,5,6')!;
    const rep = buildActivityReport(cand, p, [c], an);
    const data = buildDocxTemplateData(rep, p.reportMeta, cand, p.name);
    const cell = data.ogrenciler[0].calisma_tarihi_ve_saati;

    expect(cell).toBe(
      '29.12.2026 · 1-6. Dersler arası\nBeden Eğitimi ve Spor, Türk Dili ve Edebiyatı, Felsefe',
    );
    expect(cell).not.toContain('Çıkacağı:');
    expect(cell).not.toContain('Sınıfta kalacağı');
  });
});
