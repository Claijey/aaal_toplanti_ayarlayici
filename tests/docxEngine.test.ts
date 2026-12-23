import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import PizZip from 'pizzip';
import { buildActivityReport } from '../src/lib/activity';
import { analyze } from '../src/lib/analysis';
import { createReportMeta } from '../src/lib/constants';
import {
  base64ToBytes,
  buildDocxFileName,
  buildDocxTemplateData,
  bytesToBase64,
  enforceTimesNewRoman,
  fillDocxTemplate,
  formatCompactPeriodRange,
  formatWorkScheduleCell,
} from '../src/lib/docxEngine';
import { optimize } from '../src/lib/optimizer';
import { DEFAULT_PERIODS } from '../src/lib/parser';
import type { ClassSchedule, ClubMember, ClubProfile } from '../src/lib/types';

const TEMPLATE_PATH = path.resolve(__dirname, '..', 'public', 'templates', 'faaliyet_sablon.docx');
const P8 = DEFAULT_PERIODS.slice(0, 8);

const LESSONS: [string, string, string][] = [
  ['TDE', 'TÜRK DİLİ VE EDEBİYATI', 'C.TDE'],
  ['GÖRMÜZ', 'GÖRSEL SANATLAR/MÜZİK', 'N.GÖR'],
  ['BEDEN2', 'BEDEN EĞİTİMİ VE SPOR', 'B.BED'],
  ['FEL', 'FELSEFE', 'T.FEL'],
  ['SEÇKİM', 'SEÇMELİ KİMYA', 'M.KİM'],
  ['PTU2', 'PROJE TASARIMI VE UYGULAMALARI', 'F.FİZ'],
  ['FİZ', 'FİZİK', 'F.FİZ'],
  ['TAR', 'TARİH', 'S.TAR'],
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

function assertOnlyTimesNewRoman(xml: string, label: string) {
  expect(xml, `${label} asciiTheme/hAnsiTheme`).not.toMatch(/w:(?:asciiTheme|hAnsiTheme|eastAsiaTheme|csTheme|cstheme)=/);
  const fontValues = [...xml.matchAll(/w:(?:ascii|hAnsi|eastAsia|cs)="([^"]+)"/g)].map((m) => m[1]);
  expect(fontValues.length, `${label} rFonts present`).toBeGreaterThan(0);
  const nonTnr = [...new Set(fontValues)].filter((f) => f !== 'Times New Roman');
  expect(nonTnr, `${label} non-TNR fonts`).toEqual([]);
}

describe('DOCX template engine (pizzip + docxtemplater)', () => {
  it('en kısa ders aralığı formatlarını doğru üretir', () => {
    expect(formatCompactPeriodRange([5])).toBe('5. Ders');
    expect(formatCompactPeriodRange([1, 2])).toBe('1-2. Dersler');
    expect(formatCompactPeriodRange([1, 2, 3, 4, 5, 6])).toBe('1-6. Dersler arası');
    expect(formatCompactPeriodRange([1, 2, 5, 6, 7, 8])).toBe('1-2, 5-8. Dersler');
    expect(formatCompactPeriodRange([1, 3])).toBe('1, 3. Dersler');
  });

  it('Çalışma Tarihi ve Saati hücresinde tek satır / 2 satır ve dateInHeader kuralını uygular', () => {
    expect(formatWorkScheduleCell('29.12.2026', [1, 2], ['Felsefe'], false)).toBe(
      '29.12.2026 · 1-2. Dersler — Felsefe',
    );
    expect(
      formatWorkScheduleCell(
        '29.12.2026',
        [1, 2, 3, 4, 5, 6],
        ['Beden Eğitimi ve Spor', 'Türk Dili ve Edebiyatı', 'Felsefe'],
        false,
      ),
    ).toBe('29.12.2026 · 1-6. Dersler arası\nBeden Eğitimi ve Spor, Türk Dili ve Edebiyatı, Felsefe');
    expect(
      formatWorkScheduleCell(
        '29.12.2026',
        [1, 2, 3, 4, 5, 6],
        ['Beden Eğitimi ve Spor', 'Türk Dili ve Edebiyatı', 'Felsefe'],
        true,
      ),
    ).toBe('1-6. Dersler arası\nBeden Eğitimi ve Spor, Türk Dili ve Edebiyatı, Felsefe');
  });

  it('10 öğrencilik kadroyla sade metin, %100 Times New Roman ve ortalı hücre üretir', () => {
    const templateBytes = new Uint8Array(fs.readFileSync(TEMPLATE_PATH));
    const c11I = mkClass('11İ', ['TDE', 'TDE', 'SEÇKİM', 'SEÇKİM', 'GÖRMÜZ', 'GÖRMÜZ', 'TAR', 'TAR']);
    const c10H = mkClass('10H', ['BEDEN2', 'BEDEN2', 'TDE', 'TDE', 'FEL', 'FEL', 'GÖRMÜZ', 'GÖRMÜZ']);
    const classes = [c11I, c10H];
    const analysis = analyze(classes);

    const members: ClubMember[] = [
      { id: '1', fullName: 'İsmail Şahin', studentNo: '1012', className: '11İ' },
      { id: '2', fullName: 'Çağla Öztürk', studentNo: '1024', className: '11İ' },
      { id: '3', fullName: 'Yağmur Gürbüz', studentNo: '1038', className: '11İ' },
      { id: '4', fullName: 'Işıl Aydın', studentNo: '1049', className: '11İ' },
      { id: '5', fullName: 'Ömer Faruk Çetin', studentNo: '1055', className: '11İ' },
      { id: '6', fullName: 'Şeyma Kılıç', studentNo: '2011', className: '10H' },
      { id: '7', fullName: 'Batuhan Erdoğan', studentNo: '2022', className: '10H' },
      { id: '8', fullName: 'Eylül Ünal', studentNo: '2033', className: '10H' },
      { id: '9', fullName: 'Gökhan Özdemir', studentNo: '2044', className: '10H' },
      { id: '10', fullName: 'Defne Akşit', studentNo: '2055', className: '10H' },
    ];

    const profile: ClubProfile = {
      id: 'girisim',
      name: 'Girişimcilik Kulübü',
      participants: [
        { className: '10H', members: 5, mandatory: false },
        { className: '11İ', members: 5, mandatory: true },
      ],
      members,
      reportMeta: {
        ...createReportMeta('Girişimcilik Kulübü', 'Atatürk Anadolu Lisesi Müdürlüğü'),
        date: '29.12.2026',
        advisorName: 'Ahmet Yılmaz',
        advisorTitle: 'Fizik Öğretmeni',
        includeBlockedColumn: true,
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

    const opt = optimize(classes, analysis, profile);
    const cand = opt.candidates.find((c) => c.periods.join(',') === '1,2,3,4,5,6')!;
    const report = buildActivityReport(cand, profile, classes, analysis);
    const data = buildDocxTemplateData(report, profile.reportMeta, cand, profile.name);

    expect(data.kulup_adi).toBe('Girişimcilik');
    expect(data.ust_tarih).toBe('');
    const outBytes = fillDocxTemplate(templateBytes, data);

    const zip = new PizZip(outBytes);
    const docXml = zip.file('word/document.xml')!.asText();
    const stylesXml = zip.file('word/styles.xml')!.asText();
    const plainText = docXml.replace(/<[^>]+>/g, '');

    // 1) Doldurulmamış etiket, yasaklı ön ek veya FKB/Mat satırı yok
    expect(plainText).not.toContain('{');
    expect(plainText).not.toContain('}');
    expect(plainText).not.toContain('Kulübü Kulübü');
    expect(plainText).not.toContain('Sınıfta kalacağı');
    expect(plainText).not.toContain('Çıkacağı:');
    expect(plainText).not.toMatch(/\b1-2\.\s+Türk/);
    expect(plainText).not.toMatch(/\b5-6\.\s+Görsel/);

    // 2) Yeni sade hücre formatı doğru
    expect(plainText).toContain('29.12.2026 · 1-6. Dersler arası');
    expect(plainText).toContain('Beden Eğitimi ve Spor, Türk Dili ve Edebiyatı, Felsefe');
    expect(plainText).toContain('29.12.2026 · 1-2, 5-6. Dersler');
    expect(plainText).toContain('Türk Dili ve Edebiyatı, Görsel Sanatlar/Müzik');

    // 3) Tüm öğrenciler ve Türkçe karakterler eksiksiz
    for (const m of members) {
      expect(plainText).toContain(m.fullName);
      expect(plainText).toContain(m.studentNo);
      expect(plainText).toContain(m.className);
    }
    for (const ch of ['İ', 'ı', 'Ş', 'ş', 'Ğ', 'ğ', 'Ü', 'ü', 'Ö', 'ö', 'Ç', 'ç']) {
      expect(plainText, `Türkçe karakter: ${ch}`).toContain(ch);
    }

    // 4) %100 Times New Roman & sıfır tema fontu kalıntısı
    assertOnlyTimesNewRoman(docXml, 'word/document.xml');
    assertOnlyTimesNewRoman(stylesXml, 'word/styles.xml');

    // 5) Her <w:r> içinde Times New Roman rFonts bulunmalı (kulup_adi dahil)
    const runs = [...docXml.matchAll(/<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g)];
    expect(runs.length).toBeGreaterThan(20);
    for (const [, inner] of runs) {
      expect(inner).toContain('Times New Roman');
    }

    // 6) Tablo satır sayısı ve dikey ortalama + hücre padding
    expect((docXml.match(/<w:tr\b/g) || []).length).toBe(31);
    expect(docXml).toContain('<w:vAlign w:val="center"/>');
    expect(docXml).toContain('<w:tcMar>');

    // 7) dateInHeader: true test (tarih sağ üste tek sefer yazılır, satırlarda tekrarlanmaz)
    const headerModeData = buildDocxTemplateData(
      report,
      { ...profile.reportMeta, dateInHeader: true },
      cand,
      profile.name,
    );
    expect(headerModeData.ust_tarih).toBe('29.12.2026');
    const outHeaderZip = new PizZip(fillDocxTemplate(templateBytes, headerModeData));
    const headerPlain = outHeaderZip.file('word/document.xml')!.asText().replace(/<[^>]+>/g, '');
    expect(headerPlain.split('29.12.2026').length - 1).toBe(1);
    expect(headerPlain).toContain('1-6. Dersler arası');
    expect(headerPlain).not.toContain('29.12.2026 ·');
  });

  it('XML post-process kirli tema fontlarını (Calibri, asciiTheme) tamamen temizler', () => {
    const dirtyZip = new PizZip();
    dirtyZip.file(
      'word/styles.xml',
      '<w:styles><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>',
    );
    dirtyZip.file(
      'word/document.xml',
      '<w:document><w:body><w:p><w:r><w:t>Deneme</w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/></w:rPr><w:t>Test</w:t></w:r></w:p></w:body></w:document>',
    );
    enforceTimesNewRoman(dirtyZip);
    assertOnlyTimesNewRoman(dirtyZip.file('word/styles.xml')!.asText(), 'dirty styles.xml');
    assertOnlyTimesNewRoman(dirtyZip.file('word/document.xml')!.asText(), 'dirty document.xml');
  });

  it('dosya adını GG-AA-YYYY formatında üretir ve base64 round-trip bozulmaz', () => {
    expect(buildDocxFileName('29.12.2026')).toBe('Faaliyet_Raporu_29-12-2026.docx');
    const sample = new Uint8Array([0, 1, 2, 127, 128, 254, 255]);
    expect(base64ToBytes(bytesToBase64(sample))).toEqual(sample);
  });
});
