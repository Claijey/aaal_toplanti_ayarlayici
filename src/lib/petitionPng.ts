// Resmi A4 dilekçe PNG üreticisi — `.docx` ile birebir aynı `DocxTemplateData` kaynağını kullanır.
// Her zaman tam beyaz (#FFFFFF) A4 kağıt üzerine saf siyah (#000000) mürekkep ve serif tipografi üretir.
import { buildDocxFileName, type DocxSaveResult, type DocxTemplateData } from './docxEngine';

export const PETITION_W = 1240;
export const PETITION_MIN_H = 1754;
export const PETITION_SCALE = 2; // 2480px genişlik (yüksek çözünürlük)
const MARGIN_X = 110;
const MARGIN_Y = 100;
const TABLE_W = PETITION_W - MARGIN_X * 2; // 1020px
const SERIF = '"Times New Roman", "Liberation Serif", "Noto Serif", Georgia, serif';
const PNG_MIME = 'image/png';

/** `Faaliyet_Raporu_GG-AA-YYYY.png` (DOCX ile birebir aynı adlandırma). */
export function buildPetitionPngFileName(dateStr: string): string {
  return buildDocxFileName(dateStr).replace(/\.docx$/i, '.png');
}

/** Üst okul adından resmi hitap satırını türetir. */
export function buildAddresseeLine(schoolName: string): string {
  const upper = schoolName.normalize('NFC').toLocaleUpperCase('tr-TR').trim();
  if (!upper || upper.includes('ATATÜRK ANADOLU LİSESİ')) {
    return 'ATATÜRK ANADOLU LİSESİ MÜDÜRLÜĞÜNE';
  }
  if (upper.endsWith('MÜDÜRLÜĞÜNE')) return upper;
  if (upper.endsWith('MÜDÜRLÜĞÜ')) return `${upper}NE`;
  return `${upper} MÜDÜRLÜĞÜNE`;
}

/** Metni belirtilen piksel genişliğine göre satırlara böler (explicit `\n` satırlarını korur). */
function wrapParagraph(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    const clean = para.replace(/\s+/g, ' ').trim();
    if (!clean) {
      out.push('');
      continue;
    }
    const words = clean.split(' ');
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(next).width <= maxWidth) {
        cur = next;
      } else {
        if (cur) out.push(cur);
        if (ctx.measureText(w).width <= maxWidth) {
          cur = w;
        } else {
          let chunk = '';
          for (const ch of w) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              out.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          cur = chunk;
        }
      }
    }
    if (cur) out.push(cur);
  }
  return out;
}

/** Girintili paragraf satırlarını ölçer (ilk satır `indentPx` kadar daha dar). */
function wrapIndented(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  indentPx: number,
): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  let lineIdx = 0;
  for (const w of words) {
    const limit = lineIdx === 0 ? maxWidth - indentPx : maxWidth;
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= limit) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      cur = w;
      lineIdx++;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Tablo sütun genişlikleri (ornekfaaliyetdilekce.docx oranı: 2415 / 1136 / 1016 / 5375). */
export const PETITION_COLS = [
  { title: 'Adı Soyadı', width: 248, align: 'left' as const },
  { title: 'Sınıfı', width: 116, align: 'center' as const },
  { title: 'No', width: 104, align: 'center' as const },
  { title: 'Çalışma Tarihi ve Saati', width: 552, align: 'left' as const },
];

/** Satır yüksekliğine göre dinamik toplam A4 yüksekliğini hesaplar (en az 1754px). */
export function computePetitionHeight(contentBottomY: number): number {
  return Math.max(PETITION_MIN_H, Math.ceil(contentBottomY + MARGIN_Y));
}

interface MeasuredCellRow {
  cells: string[][];
  height: number;
}

/**
 * `.docx` ile birebir aynı veriyi kullanarak 1240px mantıksal genişlikte (`2x` = 2480px)
 * tam beyaz (#FFFFFF) + saf siyah (#000000) resmi A4 dilekçe PNG canvas'ı üretir.
 */
export function renderPetitionPngCanvas(data: DocxTemplateData): HTMLCanvasElement {
  const mCanvas = document.createElement('canvas');
  mCanvas.width = 16;
  mCanvas.height = 16;
  const mctx = mCanvas.getContext('2d')!;

  const padX = 14;
  const padY = 13;
  const cellLineH = 29;
  const headerH = 58;

  // 1) Üst başlık satırları ölçümü
  mctx.font = `700 24px ${SERIF}`;
  const schoolLines = wrapParagraph(mctx, data.okul_adi, TABLE_W - 40);

  mctx.font = `700 23px ${SERIF}`;
  const addresseeLines = wrapParagraph(mctx, buildAddresseeLine(data.okul_adi), TABLE_W - 20);

  const bodyText = `Aşağıda ismi bulunan öğrencilerin ${data.kulup_adi} Kulübü çalışması için katılmadığı derslerde görevli izinli sayılmasını makamınızca uygun görüldüğü takdirde olurlarınıza arz ederim.`;
  mctx.font = `400 23px ${SERIF}`;
  const bodyIndent = 64;
  const bodyLines = wrapIndented(mctx, bodyText, TABLE_W, bodyIndent);

  // 2) Öğrenci satırları ölçümü
  const measuredRows: MeasuredCellRow[] = data.ogrenciler.map((s) => {
    const raw = [s.ad_soyad, s.sinif, s.okul_no || '—', s.calisma_tarihi_ve_saati];
    const cells = raw.map((val, i) => {
      mctx.font = `400 ${i === 3 ? 20 : 21}px ${SERIF}`;
      return wrapParagraph(mctx, val, PETITION_COLS[i].width - padX * 2);
    });
    const maxLines = Math.max(1, ...cells.map((c) => c.length));
    return {
      cells,
      height: Math.max(54, maxLines * cellLineH + padY * 2),
    };
  });

  // 3) Dikey yerleşim hesabı
  let calcY = MARGIN_Y;
  calcY += 32; // T.C.
  calcY += 32; // YENİMAHALLE KAYMAKAMLIĞI
  calcY += schoolLines.length * 32; // Okul adı
  calcY += 44; // boşluk
  calcY += 32; // KONU: ... (+ sağ üst tarih)
  calcY += 46; // boşluk
  calcY += addresseeLines.length * 32; // MÜDÜRLÜĞÜNE
  calcY += 38; // boşluk
  calcY += bodyLines.length * 35; // dilekçe paragrafı
  calcY += 50; // boşluk

  // İmza alanı
  const hasAdvisor = Boolean(data.danisman_ogretmen || data.danisman_unvan);
  const hasPrincipal = Boolean(data.mudur_adi);
  const sigBlockH = hasAdvisor || hasPrincipal ? 72 : 0;
  calcY += sigBlockH + 46;

  // Tablo
  const tableRowsH =
    measuredRows.length > 0 ? measuredRows.reduce((sum, r) => sum + r.height, 0) : 64;
  calcY += headerH + tableRowsH;

  const totalH = computePetitionHeight(calcY);

  // 4) Yüksek çözünürlüklü (2x retina) çizim
  const canvas = document.createElement('canvas');
  canvas.width = PETITION_W * PETITION_SCALE;
  canvas.height = totalH * PETITION_SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(PETITION_SCALE, PETITION_SCALE);

  // Daima tam beyaz A4 kağıt, saf siyah mürekkep
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PETITION_W, totalH);
  ctx.fillStyle = '#000000';

  let y = MARGIN_Y;

  // Üst başlık (ortalı, bold)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `700 24px ${SERIF}`;
  ctx.fillText('T.C.', PETITION_W / 2, y);
  y += 32;
  ctx.fillText('YENİMAHALLE KAYMAKAMLIĞI', PETITION_W / 2, y);
  y += 32;
  for (const ln of schoolLines) {
    ctx.fillText(ln, PETITION_W / 2, y);
    y += 32;
  }

  y += 44;

  // KONU: Öğrenci İzni (+ sağ üstte ust_tarih varsa tek sefer)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 23px ${SERIF}`;
  ctx.fillText('KONU:', MARGIN_X, y);
  const konuW = ctx.measureText('KONU:').width;
  ctx.font = `400 23px ${SERIF}`;
  ctx.fillText(' Öğrenci İzni', MARGIN_X + konuW, y);
  if (data.ust_tarih) {
    ctx.textAlign = 'right';
    ctx.font = `400 23px ${SERIF}`;
    ctx.fillText(data.ust_tarih, MARGIN_X + TABLE_W, y);
  }
  y += 32 + 46;

  // Hitap (ortalı)
  ctx.textAlign = 'center';
  ctx.font = `700 23px ${SERIF}`;
  for (const ln of addresseeLines) {
    ctx.fillText(ln, PETITION_W / 2, y);
    y += 32;
  }
  y += 38;

  // Girintili dilekçe paragrafı
  ctx.textAlign = 'left';
  ctx.font = `400 23px ${SERIF}`;
  bodyLines.forEach((ln, idx) => {
    const startX = idx === 0 ? MARGIN_X + bodyIndent : MARGIN_X;
    ctx.fillText(ln, startX, y);
    y += 35;
  });
  y += 50;

  // İmza blokları (sağda danışman, isteğe bağlı solda müdür)
  if (hasAdvisor || hasPrincipal) {
    const blockW = 360;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    if (hasPrincipal) {
      const lx = MARGIN_X + 20 + blockW / 2;
      ctx.font = `400 22px ${SERIF}`;
      ctx.fillText(data.mudur_adi, lx, y);
      ctx.font = `400 21px ${SERIF}`;
      ctx.fillText(data.mudur_unvan || 'Okul Müdürü', lx, y + 32);
    }
    if (hasAdvisor) {
      const rx = MARGIN_X + TABLE_W - 20 - blockW / 2;
      ctx.font = `400 22px ${SERIF}`;
      ctx.fillText(data.danisman_ogretmen || '', rx, y);
      ctx.font = `400 21px ${SERIF}`;
      ctx.fillText(data.danisman_unvan || 'Danışman Öğretmen', rx, y + 32);
    }
    y += sigBlockH + 46;
  }

  // ==================== ÖĞRENCİ TABLOSU ====================
  const tableTop = y;
  const tableTotalH = headerH + tableRowsH;

  // Başlık metinleri (dikeyde tam ortalı)
  let cx = MARGIN_X;
  ctx.fillStyle = '#000000';
  ctx.font = `700 21px ${SERIF}`;
  ctx.textBaseline = 'middle';
  for (const col of PETITION_COLS) {
    ctx.textAlign = col.align === 'center' ? 'center' : 'left';
    const tx = col.align === 'center' ? cx + col.width / 2 : cx + padX;
    ctx.fillText(col.title, tx, tableTop + headerH / 2);
    cx += col.width;
  }

  // Satır metinleri (dikeyde tam ortalı)
  let ry = tableTop + headerH;
  if (measuredRows.length === 0) {
    ctx.font = `400 20px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#555555';
    ctx.fillText('Kulüp üye listesi boş.', MARGIN_X + TABLE_W / 2, ry + 32);
    ctx.fillStyle = '#000000';
  } else {
    for (const mr of measuredRows) {
      let colX = MARGIN_X;
      mr.cells.forEach((lines, ci) => {
        const col = PETITION_COLS[ci];
        ctx.font = `400 ${ci === 3 ? 20 : 21}px ${SERIF}`;
        ctx.fillStyle = '#000000';
        ctx.textBaseline = 'middle';
        ctx.textAlign = col.align === 'center' ? 'center' : 'left';
        const tx = col.align === 'center' ? colX + col.width / 2 : colX + padX;
        const blockH = lines.length * cellLineH;
        const startY = ry + (mr.height - blockH) / 2 + cellLineH / 2;
        lines.forEach((ln, li) => {
          ctx.fillText(ln, tx, startY + li * cellLineH);
        });
        colX += col.width;
      });
      ry += mr.height;
    }
  }

  // Keskin 1.5px solid #000000 dış ve iç çizgiler
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  // Dış çerçeve
  ctx.rect(MARGIN_X, tableTop, TABLE_W, tableTotalH);
  // İç dikey sütun çizgileri
  let vx = MARGIN_X;
  for (let i = 0; i < PETITION_COLS.length - 1; i++) {
    vx += PETITION_COLS[i].width;
    ctx.moveTo(vx, tableTop);
    ctx.lineTo(vx, tableTop + tableTotalH);
  }
  // Başlık altı yatay çizgi
  let hy = tableTop + headerH;
  ctx.moveTo(MARGIN_X, hy);
  ctx.lineTo(MARGIN_X + TABLE_W, hy);
  // Satır arası yatay çizgiler
  for (let i = 0; i < measuredRows.length - 1; i++) {
    hy += measuredRows[i].height;
    ctx.moveTo(MARGIN_X, hy);
    ctx.lineTo(MARGIN_X + TABLE_W, hy);
  }
  ctx.stroke();

  return canvas;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.replace(/^data:image\/png;base64,/, '');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * PNG dilekçesini Android WebView'da mevcut `AAALBridge.saveFile` / `saveAndShareFile` köprüsüyle
 * `image/png` olarak `Downloads/Faaliyet_Raporu_GG-AA-YYYY.png` altına kaydeder.
 */
export async function saveOrSharePetitionPng(
  canvas: HTMLCanvasElement,
  fileName: string,
  share: boolean,
): Promise<DocxSaveResult> {
  const safeName = fileName.endsWith('.png') ? fileName : `${fileName}.png`;
  const dataUrl = canvas.toDataURL(PNG_MIME);
  const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');

  if (window.AAALBridge) {
    const fn = share ? window.AAALBridge.saveAndShareFile : window.AAALBridge.saveFile;
    if (typeof fn === 'function') {
      try {
        const raw = fn.call(window.AAALBridge, base64, safeName, PNG_MIME);
        return JSON.parse(raw) as DocxSaveResult;
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'PNG kaydedilemedi.',
        };
      }
    }
    if (!share && typeof window.AAALBridge.saveImage === 'function') {
      try {
        const raw = window.AAALBridge.saveImage(base64, safeName);
        return JSON.parse(raw) as DocxSaveResult;
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'PNG kaydedilemedi.',
        };
      }
    }
  }

  const bytes = dataUrlToBytes(dataUrl);
  const blobPart: BlobPart = new Uint8Array(bytes);
  const blob = new Blob([blobPart], { type: PNG_MIME });

  if (share && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], safeName, { type: PNG_MIME });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: safeName });
        return { ok: true, location: safeName, shared: true };
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: false, error: 'Paylaşım iptal edildi.' };
      }
    }
  }

  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { ok: true, location: safeName, shared: false };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'İndirme başlatılamadı.',
    };
  }
}
