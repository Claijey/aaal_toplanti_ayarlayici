// pdf.js belge nesnesinden koordinatlı metin öğelerini çıkarır.
// Tarayıcı ve Node ortak kullanır; pdf.js modülüne doğrudan bağımlı değildir.
import type { RawItem } from './types';
import { parseSchedulePage } from './parser';
import type { ClassSchedule } from './types';

interface TextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
}

export interface PdfDocLike {
  numPages: number;
  getPage(n: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }>;
}

export async function extractPageItems(doc: PdfDocLike, pageNo: number): Promise<RawItem[]> {
  const page = await doc.getPage(pageNo);
  const content = await page.getTextContent();
  const out: RawItem[] = [];
  for (const raw of content.items as TextItemLike[]) {
    if (typeof raw.str !== 'string' || !raw.transform) continue;
    const str = raw.str.normalize('NFC');
    if (!str.trim()) continue;
    const [, , c, d, x, y] = raw.transform;
    out.push({ str, x, y, w: raw.width ?? 0, h: raw.height || Math.hypot(c, d) });
  }
  return out;
}

export interface ParseReport {
  file: string;
  pages: number;
  classes: ClassSchedule[];
  skipped: number[];
}

/** Belgedeki tüm sayfaları dolaşır; her program sayfası bir şube olarak döner. */
export async function parseDocument(doc: PdfDocLike, file: string): Promise<ParseReport> {
  const classes: ClassSchedule[] = [];
  const skipped: number[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const items = await extractPageItems(doc, p);
    const cls = parseSchedulePage(items, file, p);
    if (cls) classes.push(cls);
    else skipped.push(p);
  }
  return { file, pages: doc.numPages, classes, skipped };
}
