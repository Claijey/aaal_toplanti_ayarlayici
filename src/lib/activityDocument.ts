// Resmi T.C. MEB / okul görevlendirme ve faaliyet izin çizelgesi üreticisi.
// Çıktı: 1240×1754 px (A4 150 DPI) beyaz, siyah-gri resmi tipografi; çok sayfalı PNG + saf JS PDF 1.4.
import { periodRange, timeRange } from './optimizer';
import { DEFAULT_SCHOOL_NAME } from './constants';
import { suggestDateForWeekday, type ActivityReport } from './activity';
import { savePosterCanvas, type SaveImageResult } from './summaryImage';
import type { ActivityReportMeta, Candidate } from './types';

export const A4_W = 1240;
export const A4_H = 1754;
const MARGIN_X = 68;
const TABLE_W = A4_W - MARGIN_X * 2; // 1104px
const FONT = '"Times New Roman", "Liberation Serif", Georgia, -apple-system, serif';
const SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, Roboto, sans-serif';

function todayDot(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      cur = candidate;
    } else {
      if (cur) lines.push(cur);
      if (ctx.measureText(w).width <= maxWidth) {
        cur = w;
      } else {
        // Çok uzun tek kelimeyi karakter bazlı kır
        let chunk = '';
        for (const ch of w) {
          if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        cur = chunk;
      }
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

interface ColDef {
  title: string;
  width: number;
  align: 'left' | 'center';
}

function getColumns(includeBlocked: boolean): ColDef[] {
  if (includeBlocked) {
    return [
      { title: 'S.No', width: 56, align: 'center' },
      { title: 'Okul No', width: 88, align: 'center' },
      { title: 'Adı Soyadı', width: 206, align: 'left' },
      { title: 'Sınıf', width: 70, align: 'center' },
      { title: 'İzinli Dersler', width: 138, align: 'left' },
      { title: 'Çıkacağı Dersler', width: 294, align: 'left' },
      { title: 'Sınıfta Kalacağı\n(FKB/Mat)', width: 252, align: 'left' },
    ];
  }
  return [
    { title: 'S.No', width: 62, align: 'center' },
    { title: 'Okul No', width: 96, align: 'center' },
    { title: 'Adı Soyadı', width: 248, align: 'left' },
    { title: 'Sınıf', width: 82, align: 'center' },
    { title: 'İzinli Dersler', width: 162, align: 'left' },
    { title: 'Çıkacağı Dersler', width: 454, align: 'left' },
  ];
}

interface MeasuredRow {
  row: ActivityReport['rows'][number];
  cells: string[][]; // her sütun için satır dizisi
  height: number;
}

function measureRows(
  ctx: CanvasRenderingContext2D,
  report: ActivityReport,
  cols: ColDef[],
  includeBlocked: boolean,
): MeasuredRow[] {
  const lineH = 22;
  const padX = 10;
  const padY = 10;
  ctx.font = `400 16px ${SANS}`;

  return report.rows.map((r) => {
    const rawValues = [
      String(r.no),
      r.member.studentNo || '—',
      r.member.fullName,
      r.member.className,
      r.excusedPeriodsText,
      r.excusedLessonsText,
      ...(includeBlocked ? [r.blockedPeriods.length ? r.blockedLessonsText : '—'] : []),
    ];
    const cells = rawValues.map((val, i) => {
      if (i === 2) ctx.font = `600 16px ${SANS}`;
      else ctx.font = `400 15.5px ${SANS}`;
      return wrapTextLines(ctx, val, cols[i].width - padX * 2);
    });
    const maxLines = Math.max(1, ...cells.map((c) => c.length));
    return {
      row: r,
      cells,
      height: Math.max(40, maxLines * lineH + padY * 2),
    };
  });
}

function drawOfficialHeader(
  ctx: CanvasRenderingContext2D,
  meta: ActivityReportMeta,
  clubName: string,
  candidate: Candidate,
  report: ActivityReport,
  compact: boolean,
): number {
  const school = (meta.schoolName.trim() || DEFAULT_SCHOOL_NAME).toLocaleUpperCase('tr-TR');
  const topic = meta.topic.trim() || `${clubName} Faaliyeti`;
  const dateText = meta.date.trim() || suggestDateForWeekday(candidate.day);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#111111';

  let y = 60;
  if (!compact) {
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('T.C.', A4_W / 2, y);
    y += 28;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('MİLLİ EĞİTİM BAKANLIĞI', A4_W / 2, y);
    y += 28;
  }

  ctx.font = `700 ${compact ? 19 : 23}px ${FONT}`;
  for (const line of wrapTextLines(ctx, school, TABLE_W - 80)) {
    ctx.fillText(line, A4_W / 2, y);
    y += compact ? 24 : 29;
  }

  y += 6;
  ctx.font = `700 ${compact ? 17 : 20}px ${SANS}`;
  ctx.fillStyle = '#1D1D1F';
  ctx.fillText('KULÜP FAALİYETİ İZİN VE GÖREVLENDİRME ÇİZELGESİ', A4_W / 2, y);
  y += compact ? 28 : 34;

  // Resmi çift çizgi
  ctx.fillStyle = '#111111';
  ctx.fillRect(MARGIN_X, y, TABLE_W, 2);
  ctx.fillRect(MARGIN_X, y + 5, TABLE_W, 1);
  y += 20;

  if (compact) return y;

  // Meta bilgi tablosu (2 sütun, hairline)
  const halfW = TABLE_W / 2;
  const metaRows: [string, string, string, string][] = [
    ['Kulüp Adı', clubName, 'Faaliyet Tarihi', `${dateText} (${candidate.dayName})`],
    ['Faaliyet Konusu', topic, 'Saat / Ders Aralığı', `${timeRange(candidate)} (${periodRange(candidate)})`],
    [
      'Toplam Öğrenci',
      `${report.totalStudents} öğrenci (${report.totalExcusedHours} kişi-ders)`,
      'Ders Programı Tarihi',
      report.programDate || '—',
    ],
  ];

  const metaTop = y;
  const labelW = 166;
  metaRows.forEach((mr, i) => {
    ctx.font = `600 14.5px ${SANS}`;
    const leftValLines = wrapTextLines(ctx, mr[1], halfW - labelW - 20);
    const rightValLines = wrapTextLines(ctx, mr[3], halfW - labelW - 20);
    const rh = Math.max(36, Math.max(leftValLines.length, rightValLines.length) * 20 + 16);

    ctx.fillStyle = '#F3F3F6';
    ctx.fillRect(MARGIN_X, y, labelW, rh);
    ctx.fillRect(MARGIN_X + halfW, y, labelW, rh);

    ctx.strokeStyle = '#99999F';
    ctx.lineWidth = 1;
    ctx.strokeRect(MARGIN_X, y, halfW, rh);
    ctx.strokeRect(MARGIN_X + halfW, y, halfW, rh);
    ctx.beginPath();
    ctx.moveTo(MARGIN_X + labelW, y);
    ctx.lineTo(MARGIN_X + labelW, y + rh);
    ctx.moveTo(MARGIN_X + halfW + labelW, y);
    ctx.lineTo(MARGIN_X + halfW + labelW, y + rh);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1D1D1F';
    ctx.font = `700 13.5px ${SANS}`;
    ctx.fillText(mr[0], MARGIN_X + 10, y + rh / 2);
    ctx.fillText(mr[2], MARGIN_X + halfW + 10, y + rh / 2);

    ctx.font = `500 14.5px ${SANS}`;
    ctx.fillStyle = '#111111';
    const lStart = y + (rh - leftValLines.length * 20) / 2 + 10;
    leftValLines.forEach((ln, li) => ctx.fillText(ln, MARGIN_X + labelW + 10, lStart + li * 20));
    const rStart = y + (rh - rightValLines.length * 20) / 2 + 10;
    rightValLines.forEach((ln, ri) => ctx.fillText(ln, MARGIN_X + halfW + labelW + 10, rStart + ri * 20));

    y += rh;
    void i;
  });
  void metaTop;

  y += 20;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `400 15.5px ${FONT}`;
  ctx.fillStyle = '#1D1D1F';
  const intro =
    'Aşağıda bilgileri yer alan kulüp öğrencilerinin, belirtilen ders saatlerinde okul içi/kulüp faaliyeti kapsamında izinli ve görevli sayılmaları hususunu bilgilerinize arz ederim.';
  for (const ln of wrapTextLines(ctx, intro, TABLE_W)) {
    ctx.fillText(ln, MARGIN_X, y);
    y += 22;
  }
  y += 14;
  return y;
}

function drawTableHeader(ctx: CanvasRenderingContext2D, cols: ColDef[], y: number): number {
  const headerH = 52;
  ctx.fillStyle = '#E8E8ED';
  ctx.fillRect(MARGIN_X, y, TABLE_W, headerH);
  ctx.strokeStyle = '#1C1C1E';
  ctx.lineWidth = 1.25;
  ctx.strokeRect(MARGIN_X, y, TABLE_W, headerH);

  let cx = MARGIN_X;
  ctx.fillStyle = '#111111';
  ctx.font = `700 14px ${SANS}`;
  ctx.textBaseline = 'middle';

  cols.forEach((col, i) => {
    if (i > 0) {
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx, y + headerH);
      ctx.strokeStyle = '#7C7C82';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    const lines = col.title.split('\n');
    ctx.textAlign = 'center';
    const startY = y + headerH / 2 - ((lines.length - 1) * 16) / 2;
    lines.forEach((ln, li) => ctx.fillText(ln, cx + col.width / 2, startY + li * 16));
    cx += col.width;
  });

  return y + headerH;
}

function drawTableRow(
  ctx: CanvasRenderingContext2D,
  cols: ColDef[],
  mrow: MeasuredRow,
  y: number,
  zebra: boolean,
): number {
  if (zebra) {
    ctx.fillStyle = '#F7F7F9';
    ctx.fillRect(MARGIN_X, y, TABLE_W, mrow.height);
  }
  ctx.strokeStyle = '#99999F';
  ctx.lineWidth = 0.85;
  ctx.strokeRect(MARGIN_X, y, TABLE_W, mrow.height);

  let cx = MARGIN_X;
  const lineH = 22;
  cols.forEach((col, i) => {
    if (i > 0) {
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx, y + mrow.height);
      ctx.strokeStyle = '#B8B8BE';
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }
    const lines = mrow.cells[i];
    ctx.font = i === 2 ? `600 16px ${SANS}` : `400 15.5px ${SANS}`;
    ctx.fillStyle = i === 6 ? '#3A3A3C' : '#111111';
    ctx.textBaseline = 'middle';
    const blockH = lines.length * lineH;
    const startY = y + (mrow.height - blockH) / 2 + lineH / 2;

    if (col.align === 'center') {
      ctx.textAlign = 'center';
      lines.forEach((ln, li) => ctx.fillText(ln, cx + col.width / 2, startY + li * lineH));
    } else {
      ctx.textAlign = 'left';
      lines.forEach((ln, li) => ctx.fillText(ln, cx + 10, startY + li * lineH));
    }
    cx += col.width;
  });

  return y + mrow.height;
}

function drawSignatures(
  ctx: CanvasRenderingContext2D,
  meta: ActivityReportMeta,
  candidate: Candidate,
  topY: number,
) {
  const dateText = meta.date.trim() || suggestDateForWeekday(candidate.day);
  const blockW = 340;
  const leftX = MARGIN_X + 36;
  const rightX = A4_W - MARGIN_X - 36 - blockW;

  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';

  // Sol: Danışman Öğretmen
  ctx.font = `700 15.5px ${SANS}`;
  ctx.fillStyle = '#111111';
  ctx.fillText('Danışman Öğretmen', leftX + blockW / 2, topY + 26);

  ctx.font = `500 15.5px ${SANS}`;
  ctx.fillStyle = '#1D1D1F';
  ctx.fillText(meta.advisorName.trim() || '........................................', leftX + blockW / 2, topY + 90);
  ctx.font = `400 13.5px ${SANS}`;
  ctx.fillStyle = '#55555A';
  ctx.fillText('İmza', leftX + blockW / 2, topY + 116);

  // Sağ: Okul Müdürü / Md. Yrd.
  ctx.font = `700 15.5px ${SANS}`;
  ctx.fillStyle = '#111111';
  ctx.fillText('Uygundur', rightX + blockW / 2, topY);
  ctx.font = `500 14px ${SANS}`;
  ctx.fillStyle = '#3A3A3C';
  ctx.fillText(dateText, rightX + blockW / 2, topY + 24);

  ctx.font = `500 15.5px ${SANS}`;
  ctx.fillStyle = '#1D1D1F';
  ctx.fillText(meta.principalName.trim() || '........................................', rightX + blockW / 2, topY + 90);
  ctx.font = `400 13.5px ${SANS}`;
  ctx.fillStyle = '#55555A';
  ctx.fillText(meta.principalTitle.trim() || 'Okul Müdürü', rightX + blockW / 2, topY + 116);
}

function drawFooter(ctx: CanvasRenderingContext2D, pageNo: number, totalPages: number) {
  const fy = A4_H - 52;
  ctx.fillStyle = '#C7C7CC';
  ctx.fillRect(MARGIN_X, fy - 12, TABLE_W, 0.75);
  ctx.font = `400 12.5px ${SANS}`;
  ctx.fillStyle = '#636366';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('AAAL Toplantı Ayarlayıcı · Resmi çizelge taslağı', MARGIN_X, fy);
  ctx.textAlign = 'center';
  ctx.fillText(`Sayfa ${pageNo} / ${totalPages}`, A4_W / 2, fy);
  ctx.textAlign = 'right';
  ctx.fillText(`Oluşturma: ${todayDot()}`, A4_W - MARGIN_X, fy);
}

/**
 * Resmi A4 (1240×1754) sayfalarını oluşturur; çok öğrenci varsa otomatik sayfalara böler.
 */
export function renderActivityA4Pages(
  report: ActivityReport,
  meta: ActivityReportMeta,
  candidate: Candidate,
  clubName: string,
): HTMLCanvasElement[] {
  const includeBlocked = meta.includeBlockedColumn;
  const cols = getColumns(includeBlocked);
  const measureCtx = document.createElement('canvas').getContext('2d')!;
  const measured = measureRows(measureCtx, report, cols, includeBlocked);

  const footerReserve = 78;
  const signatureH = 174;
  const firstStartY = drawOfficialHeader(
    document.createElement('canvas').getContext('2d')!,
    meta,
    clubName,
    candidate,
    report,
    false,
  );
  const contStartY = drawOfficialHeader(
    document.createElement('canvas').getContext('2d')!,
    meta,
    clubName,
    candidate,
    report,
    true,
  );

  // Sayfalama (imza bloğu son sayfaya sığmazsa temiz bir ek imza/özet sayfası ekle)
  const pages: MeasuredRow[][] = [];
  let idx = 0;
  while (idx < measured.length || pages.length === 0) {
    const isFirst = pages.length === 0;
    const yStart = (isFirst ? firstStartY : contStartY) + 52; // + tablo başlık yüksekliği
    const maxBottom = A4_H - footerReserve;
    const pageRows: MeasuredRow[] = [];
    let curY = yStart;

    while (idx < measured.length) {
      const r = measured[idx];
      if (pageRows.length > 0 && curY + r.height > maxBottom) break;
      pageRows.push(r);
      curY += r.height;
      idx++;
    }
    pages.push(pageRows);
    if (idx >= measured.length) {
      // Son sayfaya imza sığıyor mu?
      if (curY + 34 + signatureH > maxBottom) {
        pages.push([]);
      }
      break;
    }
  }

  const totalPages = pages.length;
  return pages.map((pageRows, pIdx) => {
    const canvas = document.createElement('canvas');
    canvas.width = A4_W;
    canvas.height = A4_H;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, A4_W, A4_H);

    let y = drawOfficialHeader(ctx, meta, clubName, candidate, report, pIdx > 0);
    if (pageRows.length > 0) {
      y = drawTableHeader(ctx, cols, y);
      pageRows.forEach((mr, ri) => {
        y = drawTableRow(ctx, cols, mr, y, ri % 2 === 1);
      });
    } else if (pIdx === 0) {
      y = drawTableHeader(ctx, cols, y);
      ctx.strokeStyle = '#99999F';
      ctx.strokeRect(MARGIN_X, y, TABLE_W, 56);
      ctx.font = `400 15px ${SANS}`;
      ctx.fillStyle = '#636366';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Kulüp üye listesi boş. Faaliyet sekmesinden öğrenci ekleyin.', A4_W / 2, y + 28);
      y += 56;
    }

    if (pIdx === totalPages - 1) {
      const sigY = Math.max(y + 44, A4_H - footerReserve - signatureH - 18);
      if (report.missingClassCount > 0 && pIdx === totalPages - 1) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = `400 12.5px ${SANS}`;
        ctx.fillStyle = '#55555A';
        ctx.fillText(
          `Not: ${report.missingClassCount} öğrencinin şube ders programı PDF olarak yüklü olmadığı için ders bilgisi gösterilemedi.`,
          MARGIN_X,
          y + 12,
        );
      }
      drawSignatures(ctx, meta, candidate, sigY);
    }

    drawFooter(ctx, pIdx + 1, totalPages);
    return canvas;
  });
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.split(',')[1] ?? '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Harici kütüphanesiz saf JS PDF 1.4 üreticisi.
 * Her A4 canvas'ı yüksek kaliteli JPEG stream olarak gerçek 210×297 mm A4 sayfasına gömer.
 */
export function buildPdfBlobFromCanvases(canvases: HTMLCanvasElement[]): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLen = 0;

  const push = (data: Uint8Array) => {
    chunks.push(data);
    byteLen += data.length;
  };
  const pushStr = (s: string) => push(encoder.encode(s));

  pushStr('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const pageCount = canvases.length;
  // Obj numaralandırma:
  // 1: Catalog, 2: Pages
  // Her sayfa i için: img = 3+3i, content = 4+3i, page = 5+3i
  const addObj = (id: number, body: () => void) => {
    offsets[id] = byteLen;
    pushStr(`${id} 0 obj\n`);
    body();
    pushStr('\nendobj\n');
  };

  addObj(1, () => pushStr('<< /Type /Catalog /Pages 2 0 R >>'));
  const kids = Array.from({ length: pageCount }, (_, i) => `${5 + i * 3} 0 R`).join(' ');
  addObj(2, () => pushStr(`<< /Type /Pages /Kids [ ${kids} ] /Count ${pageCount} >>`));

  const ptW = '595.28';
  const ptH = '841.89';

  canvases.forEach((canvas, i) => {
    const imgId = 3 + i * 3;
    const contentId = 4 + i * 3;
    const pageId = 5 + i * 3;
    const jpeg = dataUrlToBytes(canvas.toDataURL('image/jpeg', 0.92));

    addObj(imgId, () => {
      pushStr(
        `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      );
      push(jpeg);
      pushStr('\nendstream');
    });

    const contentStream = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im${i} Do\nQ\n`;
    addObj(contentId, () => {
      pushStr(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream`);
    });

    addObj(pageId, () => {
      pushStr(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im${i} ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`,
      );
    });
  });

  const xrefPos = byteLen;
  const totalObjs = 2 + pageCount * 3;
  pushStr(`xref\n0 ${totalObjs + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let id = 1; id <= totalObjs; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

  const blobParts: BlobPart[] = chunks.map((u) => new Uint8Array(u));
  return new Blob(blobParts, { type: 'application/pdf' });
}

/** A4 PNG sayfasını mevcut Galeri/indirme köprüsüyle kaydeder. */
export async function saveA4Png(canvas: HTMLCanvasElement, fileName: string): Promise<SaveImageResult> {
  return savePosterCanvas(canvas, fileName);
}

/**
 * A4 PDF dosyasını indirir.
 * Tarayıcıda doğrudan `.pdf` indirir; Android APK içinde mevcut `AAALBridge` yalnızca PNG desteklediğinden
 * sessiz hata vermek yerine kullanıcıyı A4 PNG indirmeye yönlendiren net bir sonuç döndürür.
 */
export function saveA4Pdf(canvases: HTMLCanvasElement[], fileName: string): SaveImageResult {
  if (window.AAALBridge && typeof window.AAALBridge.saveImage === 'function') {
    return {
      ok: false,
      error: 'Android uygulamasında yerel köprü PNG kaydeder. A4 PNG İndir seçeneğini kullanın.',
    };
  }
  try {
    const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
    const blob = buildPdfBlobFromCanvases(canvases);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { ok: true, location: safeName };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'PDF oluşturulamadı.' };
  }
}

/** Pano kopyalama (Clipboard API + Android WebView execCommand fallback). */
export function copyPlainText(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
