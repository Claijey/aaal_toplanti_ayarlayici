// sample_pdfs/ içindeki gerçek MEB programlarıyla uçtan uca parser + gizli ders motoru doğrulaması.
import { describe, expect, it, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { parseDocument, type PdfDocLike } from '../src/lib/pdfText';
import { analyze } from '../src/lib/analysis';
import type { ClassSchedule } from '../src/lib/types';

const SAMPLE_DIR = path.resolve(process.env.SAMPLE_PDFS_DIR || path.join(__dirname, '..', 'sample_pdfs'));
const pdfFiles = fs.existsSync(SAMPLE_DIR)
  ? fs.readdirSync(SAMPLE_DIR).filter((f) => f.toLowerCase().endsWith('.pdf')).sort()
  : [];

async function load(file: string) {
  const data = new Uint8Array(fs.readFileSync(path.join(SAMPLE_DIR, file)));
  const doc = await getDocument({ data, disableFontFace: true, useSystemFonts: false, verbosity: 0 }).promise;
  try {
    return await parseDocument(doc as unknown as PdfDocLike, file);
  } finally {
    await doc.destroy();
  }
}

describe.skipIf(pdfFiles.length === 0)('MEB ders programı PDF ayrıştırıcı', () => {
  const all: ClassSchedule[] = [];
  const reports: Awaited<ReturnType<typeof load>>[] = [];

  beforeAll(async () => {
    for (const f of pdfFiles) {
      const r = await load(f);
      reports.push(r);
      all.push(...r.classes);
    }
  });

  it('her PDF sayfası bir şube olarak okunur', () => {
    for (const r of reports) {
      expect(r.skipped, `${r.file} atlanan sayfalar`).toEqual([]);
      expect(r.classes.length).toBe(r.pages);
      const names = r.classes.map((c) => c.name);
      expect(new Set(names).size).toBe(names.length);
      // Dosya adındaki sınıf seviyesiyle (ör. "11. SINIFLAR") eşleşmeli
      const grade = Number(r.file.match(/^(\d{1,2})/)?.[1]);
      if (grade) for (const c of r.classes) expect(c.grade).toBe(grade);
    }
    console.log('Okunan şubeler:', all.map((c) => c.name).join(', '));
  });

  it('başlık, saatler ve tarih doğru', () => {
    for (const c of all) {
      expect(c.name).toMatch(/^\d{1,2}[A-ZÇĞİÖŞÜ]+$/);
      expect(c.days.slice(0, 5)).toEqual(['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma']);
      expect(c.periods[0]).toMatchObject({ index: 1, start: '08:00', end: '08:40' });
      expect(c.periods[7]).toMatchObject({ index: 8, start: '14:25', end: '15:05' });
      expect(c.date).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      expect(c.classTeacher.length).toBeGreaterThan(3);
      expect(c.schoolName).toContain('ANKARA ATATÜRK ANADOLU LİSESİ');
    }
  });

  it('ızgaradaki ders sayıları ders tablosundaki haftalık saatlerle birebir tutar', () => {
    for (const c of all) {
      const counts = new Map<string, number>();
      let total = 0;
      for (const day of c.grid)
        for (const cell of day)
          for (const e of cell) {
            counts.set(e.code, (counts.get(e.code) || 0) + 1);
            total++;
            expect(e.teacher, `${c.name} ${e.code} öğretmen`).toMatch(/\./);
          }
      expect(c.lessons.length).toBeGreaterThan(5);
      const tableSum = c.lessons.reduce((s, l) => s + l.hours, 0);
      expect(total, `${c.name} toplam`).toBe(c.totalHours || tableSum);
      expect(tableSum, `${c.name} tablo toplamı`).toBe(total);
      for (const l of c.lessons) {
        expect(counts.get(l.code) || 0, `${c.name} ${l.code}`).toBe(l.hours);
        expect(l.name.length).toBeGreaterThan(1);
        expect(l.teachers.length).toBeGreaterThan(0);
      }
    }
  });

  it('Türkçe karakterler eksiksiz korunur', () => {
    const codes = new Set(all.flatMap((c) => c.lessons.map((l) => l.code)));
    const names = all.flatMap((c) => c.lessons.map((l) => l.name)).join(' ');
    const teachers = all.flatMap((c) => c.lessons.flatMap((l) => l.teachers)).join(' ');
    expect(names).toMatch(/İ/);
    expect(names).toMatch(/Ş|Ğ|Ü|Ö|Ç/);
    expect(teachers).toMatch(/[İŞĞÜÖÇ]/);
    expect([...codes].some((c) => /[İÇÖ]/.test(c))).toBe(true);
  });

  it('öğretmen kısaltmaları tam adlarla eşleşir', () => {
    const a = analyze(all);
    const list = Object.values(a.teachers);
    const resolved = list.filter((t) => t.fullName).length;
    expect(resolved / list.length).toBeGreaterThan(0.9);
  });

  it('gizli FKB/Mat dersleri tespit edilir', () => {
    const a = analyze(all);
    console.log(
      'Gizli dersler:',
      a.hidden.map((h) => `${h.className}:${h.code}(${h.teacher}→${h.branch})`).join(', '),
    );
    const has = (cls: string, code: string, branch: string) =>
      a.hidden.some((h) => h.className === cls && h.code === code && h.branch === branch);
    const names = new Set(all.map((c) => c.name));
    if (names.has('10A')) {
      expect(has('10A', 'TDT1', 'MAT')).toBe(true);
      expect(has('10A', 'PTU2', 'FIZ')).toBe(true);
      expect(has('10A', 'İBT1', 'KIM')).toBe(true);
    }
    if (names.has('11A')) {
      expect(has('11A', 'KAM1', 'MAT')).toBe(true);
      expect(has('11A', 'İÇYÇ1', 'FIZ')).toBe(true);
    }
    // Temel dersler asla gizli sayılmaz
    for (const h of a.hidden) expect(['TDE', 'TAR', 'COĞ', 'FEL', 'DİNKÜL', 'REH', 'BEDEN2', 'BYD4']).not.toContain(h.code);
  });

  it('manuel branş değişikliği gizli dersleri yeniden hesaplar', () => {
    const a = analyze(all);
    const first = a.hidden[0];
    expect(first).toBeDefined();
    const b = analyze(all, { [first.teacher]: 'NONE' });
    expect(b.hidden.some((h) => h.teacher === first.teacher)).toBe(false);
    expect(b.teachers[first.teacher].detected).toBe(first.branch);
    expect(b.teachers[first.teacher].effective).toBeNull();
  });
});
