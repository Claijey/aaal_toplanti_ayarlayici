import { MODE_LABEL } from './constants';
import { isProtected, periodRange, timeRange } from './optimizer';
import { trUpper } from './categories';
import type {
  Analysis,
  Candidate,
  Category,
  CellInfo,
  ClassSchedule,
  ClubProfile,
  Period,
  ProtectKey,
  Sci,
} from './types';

export type PosterTheme = 'dark' | 'light';

export interface SaveImageResult {
  ok: boolean;
  location?: string;
  error?: string;
}

export type MatrixCellStatus = 'attending' | 'protected' | 'outside';

export interface MatrixCell {
  periodIndex: number;
  status: MatrixCellStatus;
  code: string;
  subLabel: string;
  easy: boolean;
  hidden: boolean;
}

export interface MatrixRow {
  className: string;
  members: number;
  mandatory: boolean;
  cells: MatrixCell[];
}

export interface MatrixPeriodSummary {
  period: Period;
  selected: boolean;
  attendees: number;
}

export interface MatrixData {
  periods: MatrixPeriodSummary[];
  rows: MatrixRow[];
  hasHidden: boolean;
  lunchAfterPeriod: number | null;
  lunchStart: string;
  programDate: string;
}

interface Palette {
  bg: string;
  card: string;
  elevated: string;
  cellAtt: string;
  cellAttBorder: string;
  cellProt: string;
  cellProtBorder: string;
  cellHatch: string;
  cellOut: string;
  cellOutBorder: string;
  hairline: string;
  hairlineStrong: string;
  label: string;
  label2: string;
  label3: string;
  accent: string;
  green: string;
  orange: string;
  red: string;
  barTrack: string;
  lunchBg: string;
  lunchLine: string;
  lunchText: string;
}

const PALETTE: Record<PosterTheme, Palette> = {
  dark: {
    bg: '#0B0B0D',
    card: '#141417',
    elevated: '#1C1C21',
    cellAtt: '#1D1D22',
    cellAttBorder: 'rgba(255,255,255,0.10)',
    cellProt: '#101013',
    cellProtBorder: 'rgba(255,255,255,0.06)',
    cellHatch: 'rgba(255,255,255,0.055)',
    cellOut: '#0E0E11',
    cellOutBorder: 'rgba(255,255,255,0.035)',
    hairline: 'rgba(255,255,255,0.08)',
    hairlineStrong: 'rgba(255,255,255,0.14)',
    label: '#F5F5F7',
    label2: '#98989D',
    label3: '#636366',
    accent: '#0A84FF',
    green: '#30D158',
    orange: '#FF9F0A',
    red: '#FF453A',
    barTrack: 'rgba(255,255,255,0.09)',
    lunchBg: 'rgba(255,255,255,0.03)',
    lunchLine: 'rgba(255,255,255,0.14)',
    lunchText: '#8E8E93',
  },
  light: {
    bg: '#F5F5F7',
    card: '#FFFFFF',
    elevated: '#F5F5F7',
    cellAtt: '#F5F5F7',
    cellAttBorder: 'rgba(0,0,0,0.07)',
    cellProt: '#FAFAFC',
    cellProtBorder: 'rgba(0,0,0,0.055)',
    cellHatch: 'rgba(0,0,0,0.045)',
    cellOut: 'rgba(0,0,0,0.015)',
    cellOutBorder: 'rgba(0,0,0,0.04)',
    hairline: 'rgba(0,0,0,0.08)',
    hairlineStrong: 'rgba(0,0,0,0.13)',
    label: '#1D1D1F',
    label2: '#6E6E73',
    label3: '#98989D',
    accent: '#007AFF',
    green: '#34C759',
    orange: '#C46F00',
    red: '#D70015',
    barTrack: 'rgba(0,0,0,0.08)',
    lunchBg: 'rgba(0,0,0,0.025)',
    lunchLine: 'rgba(0,0,0,0.12)',
    lunchText: '#6E6E73',
  },
};

const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", Inter, Roboto, sans-serif';
const EXPORT_W = 1080;
const EXPORT_SCALE = 2; // 2160px retina PNG
const PAD = 44;
const CONTENT_W = EXPORT_W - PAD * 2; // 992px

const SCI_SHORT: Record<Sci, string> = {
  MAT: 'Mat',
  FIZ: 'Fiz',
  KIM: 'Kim',
  BIY: 'Biy',
};

const CAT_SHORT: Record<Category, string> = {
  MAT: 'Mat',
  FIZ: 'Fiz',
  KIM: 'Kim',
  BIY: 'Biy',
  EDB: 'Edeb',
  DIL: 'Dil',
  TARCOG: 'Tar/Coğ',
  FELDIN: 'Fel/Din',
  BGMR: 'BGMR',
  SECMELI: 'Seç',
};

/** Türkçe karakterleri güvenli ASCII dosya adına dönüştürür. */
export function buildPosterFileName(prefix: string, dayOrTag: string, timeOrRange?: string): string {
  const trMap: Record<string, string> = {
    ç: 'c',
    Ç: 'C',
    ğ: 'g',
    Ğ: 'G',
    ı: 'i',
    İ: 'I',
    ö: 'o',
    Ö: 'O',
    ş: 's',
    Ş: 'S',
    ü: 'u',
    Ü: 'U',
  };
  const slug = (s: string) =>
    s
      .replace(/[çÇğĞıİöÖşŞüÜ]/g, (ch) => trMap[ch] ?? ch)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
  const parts = [slug(prefix), slug(dayOrTag), timeOrRange ? slug(timeOrRange) : ''].filter(Boolean);
  return `${parts.join('_') || 'aaal_ozet'}.png`;
}

/** Pill genişliklerine göre satır kaydırma yerleşimi hesaplar (saf fonksiyon). */
export function layoutPillRows<T extends { width: number }>(
  items: T[],
  maxWidth: number,
  gapX = 10,
): T[][] {
  const rows: T[][] = [];
  let cur: T[] = [];
  let used = 0;
  for (const item of items) {
    const need = cur.length === 0 ? item.width : gapX + item.width;
    if (cur.length > 0 && used + need > maxWidth) {
      rows.push(cur);
      cur = [item];
      used = item.width;
    } else {
      cur.push(item);
      used += need;
    }
  }
  if (cur.length) rows.push(cur);
  return rows;
}

function protectedSubLabel(cell: CellInfo[], protect: Set<ProtectKey>): { label: string; hidden: boolean } {
  const hiddenHit = cell.find((e) => e.isHiddenBranch && protect.has('HIDDEN'));
  if (hiddenHit && hiddenHit.effectiveBranch) {
    return { label: `Gizli ${SCI_SHORT[hiddenHit.effectiveBranch]}`, hidden: true };
  }
  const coreHit = cell.find((e) => protect.has(e.category));
  if (coreHit) {
    return { label: CAT_SHORT[coreHit.category], hidden: false };
  }
  return { label: CAT_SHORT[cell[0].category], hidden: false };
}

function formatDateDot(raw: string): string {
  return raw ? raw.replace(/\//g, '.') : '';
}

function formatTodayDot(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

/** 2D Şube × Ders Saati katılım matrisinin saf veri modelini üretir. */
export function buildMatrixData(
  candidate: Candidate,
  profile: ClubProfile,
  classes: ClassSchedule[],
  analysis: Analysis,
  lunch: { start: string; end: string; afterPeriod: number } | null,
): MatrixData {
  const byName = new Map(classes.map((c) => [c.name, c]));
  const parts = profile.participants
    .filter((p) => byName.has(p.className) && p.members > 0)
    .map((p) => ({ cls: byName.get(p.className)!, members: p.members, mandatory: p.mandatory }))
    .sort(
      (a, b) =>
        a.cls.grade - b.cls.grade ||
        a.cls.name.localeCompare(b.cls.name, 'tr', { numeric: true }),
    );

  const periodsRef = parts[0]?.cls.periods ?? classes[0]?.periods ?? [];
  let maxP = Math.max(8, ...candidate.periods);
  for (const pt of parts) {
    pt.cls.grid.forEach((day) =>
      day.forEach((cell, idx) => {
        if (cell.length) maxP = Math.max(maxP, pt.cls.periods[idx]?.index ?? idx + 1);
      }),
    );
  }
  maxP = periodsRef.length ? Math.min(maxP, periodsRef.length) : maxP;

  const selectedSet = new Set(candidate.periods);
  const protect = new Set<ProtectKey>(profile.protect);
  const totals = Array.from({ length: maxP }, () => 0);
  let hasHidden = false;

  const rows: MatrixRow[] = parts.map((pt) => {
    const cells: MatrixCell[] = Array.from({ length: maxP }, (_, i) => {
      const pIdx = i + 1;
      const col = pt.cls.periods.findIndex((x) => x.index === pIdx);
      const cell: CellInfo[] = (col >= 0 && analysis.cells[pt.cls.name]?.[candidate.day]?.[col]) || [];
      const blocked = cell.length > 0 && isProtected(cell, protect);
      if (!blocked) totals[i] += pt.members;

      if (!selectedSet.has(pIdx)) {
        return { periodIndex: pIdx, status: 'outside', code: '', subLabel: '', easy: false, hidden: false };
      }
      if (blocked) {
        const sub = protectedSubLabel(cell, protect);
        if (sub.hidden) hasHidden = true;
        return {
          periodIndex: pIdx,
          status: 'protected',
          code: cell.map((e) => e.code).join('/'),
          subLabel: sub.label,
          easy: false,
          hidden: sub.hidden,
        };
      }
      const easy = cell.length === 0 || cell.every((e) => e.category === 'BGMR');
      return {
        periodIndex: pIdx,
        status: 'attending',
        code: cell.length ? cell.map((e) => e.code).join('/') : 'Boş',
        subLabel: '',
        easy,
        hidden: false,
      };
    });
    return {
      className: pt.cls.name,
      members: pt.members,
      mandatory: pt.mandatory,
      cells,
    };
  });

  const periods: MatrixPeriodSummary[] = Array.from({ length: maxP }, (_, i) => {
    const pIdx = i + 1;
    const detail = candidate.details.find((d) => d.period.index === pIdx)?.period;
    const ref = periodsRef.find((x) => x.index === pIdx);
    const period = detail ?? ref ?? { index: pIdx, start: '', end: '' };
    return {
      period,
      selected: selectedSet.has(pIdx),
      attendees: totals[i],
    };
  });

  const dates = [...new Set(parts.map((p) => p.cls.date).filter(Boolean))];
  const programDate = dates.length ? formatDateDot(dates[0]) : '';

  return {
    periods,
    rows,
    hasHidden,
    lunchAfterPeriod: lunch && lunch.afterPeriod < maxP ? lunch.afterPeriod : null,
    lunchStart: lunch?.start ?? '',
    programDate,
  };
}

/** Şube sayısına göre dengeli poster yüksekliği ve satır yüksekliğini hesaplar (saf fonksiyon). */
export function computePosterGeometry(rowCount: number): { rowH: number; posterH: number } {
  const safeRows = Math.max(1, rowCount);
  const fixedChrome =
    PAD + // top
    132 + // hero
    22 +
    102 + // bento 4 KPI
    22 +
    54 + // matrix header bar
    74 + // column headers
    92 + // total row
    20 + // matrix bottom pad
    20 +
    40 + // footer
    PAD; // bottom = 662px

  const gap = 8;
  const targetMaxH = 1450;
  const targetMinH = 1220;
  const idealForMax = Math.floor((targetMaxH - fixedChrome - (safeRows - 1) * gap) / safeRows);
  const rowH = Math.max(46, Math.min(96, idealForMax));
  const rawMatrixRowsH = safeRows * rowH + (safeRows - 1) * gap;
  const rawH = fixedChrome + rawMatrixRowsH;
  const posterH = rawH < targetMinH ? targetMinH : rawH;
  return { rowH, posterH };
}

function setTracking(ctx: CanvasRenderingContext2D, value: string) {
  const anyCtx = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in anyCtx) {
    try {
      anyCtx.letterSpacing = value;
    } catch {
      // Eski WebView'lerde desteklenmiyorsa sessizce gec
    }
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function strokeCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  border: string,
) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = border;
  ctx.stroke();
}

function drawHatchedTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  border: string,
  hatchColor: string,
) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.save();
  roundRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, Math.max(2, r - 0.5));
  ctx.clip();
  ctx.strokeStyle = hatchColor;
  ctx.lineWidth = 1;
  const step = 9;
  ctx.beginPath();
  for (let d = -h; d < w + h; d += step) {
    ctx.moveTo(x + d, y);
    ctx.lineTo(x + d - h, y + h);
  }
  ctx.stroke();
  ctx.restore();

  roundRectPath(ctx, x, y, w, h, r);
  ctx.lineWidth = 1;
  ctx.strokeStyle = border;
  ctx.stroke();
}

function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

function scoreDotColor(score: number, p: Palette): string {
  if (score >= 80) return p.green;
  if (score >= 55) return p.orange;
  return p.red;
}

function spacedTimeRange(c: Candidate): string {
  return timeRange(c).replace(/–/g, ' – ');
}

function createRetinaCanvas(logicalW: number, logicalH: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(logicalW * EXPORT_SCALE);
  canvas.height = Math.round(logicalH * EXPORT_SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(EXPORT_SCALE, EXPORT_SCALE);
  return { canvas, ctx };
}

/**
 * Apple Keynote / İsviçre tipografisi standardında, 1080px mantıksal genişlikte (2x retina = 2160px)
 * Bento + 2D Şube × Ders Saati Matrisi paylaşım kartı üretir.
 */
export function renderCandidatePoster(
  candidate: Candidate,
  profile: ClubProfile,
  classes: ClassSchedule[],
  analysis: Analysis,
  totalMembers: number,
  lunch: { start: string; end: string; afterPeriod: number } | null,
  theme: PosterTheme,
): HTMLCanvasElement {
  const p = PALETTE[theme];
  const matrix = buildMatrixData(candidate, profile, classes, analysis, lunch);
  const { rowH, posterH } = computePosterGeometry(matrix.rows.length);

  // Eğer posterH minimum 1220'ye oturduysa artan boşluğu matris satırlarına yumuşakça yay
  const rowGap = 8;
  const fixedChrome = PAD + 132 + 22 + 102 + 22 + 54 + 74 + 92 + 20 + 20 + 40 + PAD;
  const innerMatrixAvail = posterH - fixedChrome;
  const effectiveRowH =
    matrix.rows.length > 0
      ? Math.max(
          rowH,
          Math.min(116, Math.floor((innerMatrixAvail - (matrix.rows.length - 1) * rowGap) / matrix.rows.length)),
        )
      : rowH;
  const matrixRowsH = matrix.rows.length
    ? matrix.rows.length * effectiveRowH + (matrix.rows.length - 1) * rowGap
    : 80;
  const matrixCardH = 54 + 74 + matrixRowsH + 92 + 20;
  const totalH = PAD + 132 + 22 + 102 + 22 + matrixCardH + 20 + 40 + PAD;

  const { canvas, ctx } = createRetinaCanvas(EXPORT_W, totalH);

  // Zemin
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, EXPORT_W, totalH);

  let y = PAD;

  // ==================== 1. HERO HEADER ====================
  const scoreBoxW = 148;
  const scoreBoxH = 104;
  const heroLeftW = CONTENT_W - scoreBoxW - 28;

  // Eyebrow
  setTracking(ctx, '0.11em');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `600 14px ${FONT}`;
  ctx.fillStyle = p.label2;
  const clubTitle = trUpper(profile.name || 'KULÜP');
  ctx.fillText(truncateToWidth(ctx, `AAAL  ·  ${clubTitle}`, heroLeftW), PAD, y + 4);
  setTracking(ctx, '0px');

  // Ana başlık: Gün + Saat
  const timeText = spacedTimeRange(candidate);
  const isSplit = candidate.sessions.length > 1;
  ctx.textBaseline = 'top';
  setTracking(ctx, '-0.03em');
  ctx.font = `700 56px ${FONT}`;
  ctx.fillStyle = p.label;
  const dayStr = candidate.dayName;
  const dayW = ctx.measureText(dayStr).width;
  ctx.font = `500 50px ${FONT}`;
  const timeW = ctx.measureText(timeText).width;
  const fitsSingleLine = !isSplit && dayW + 22 + timeW <= heroLeftW;

  if (fitsSingleLine) {
    ctx.font = `700 56px ${FONT}`;
    ctx.fillStyle = p.label;
    ctx.fillText(dayStr, PAD, y + 30);
    ctx.font = `500 50px ${FONT}`;
    ctx.fillStyle = p.accent;
    ctx.fillText(timeText, PAD + dayW + 22, y + 35);
    setTracking(ctx, '0px');
    ctx.font = `500 18px ${FONT}`;
    ctx.fillStyle = p.label2;
    ctx.fillText(
      truncateToWidth(
        ctx,
        `${periodRange(candidate)}  ·  ${candidate.modes.map((m) => MODE_LABEL[m]).join(' / ')}`,
        heroLeftW,
      ),
      PAD,
      y + 100,
    );
  } else {
    ctx.font = `700 46px ${FONT}`;
    ctx.fillStyle = p.label;
    ctx.fillText(dayStr, PAD, y + 26);
    setTracking(ctx, '-0.02em');
    ctx.font = `500 32px ${FONT}`;
    ctx.fillStyle = p.accent;
    ctx.fillText(truncateToWidth(ctx, timeText, heroLeftW), PAD, y + 79);
    setTracking(ctx, '0px');
    ctx.font = `500 15px ${FONT}`;
    ctx.fillStyle = p.label2;
    ctx.fillText(
      truncateToWidth(ctx, `${periodRange(candidate)}  ·  ${candidate.modes.map((m) => MODE_LABEL[m]).join(' / ')}`, heroLeftW),
      PAD,
      y + 114,
    );
  }
  setTracking(ctx, '0px');

  // Sağ üst: Sade 1px hairline skor göstergesi
  const sx = PAD + CONTENT_W - scoreBoxW;
  const sy = y + 10;
  strokeCard(ctx, sx, sy, scoreBoxW, scoreBoxH, 20, p.card, p.hairlineStrong);

  const scoreStr = candidate.score.toFixed(1).replace('.', ',');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  setTracking(ctx, '-0.025em');
  ctx.font = `700 40px ${FONT}`;
  ctx.fillStyle = p.label;
  ctx.fillText(scoreStr, sx + scoreBoxW / 2, sy + 18);
  setTracking(ctx, '0.1em');
  ctx.font = `600 11px ${FONT}`;
  const lblText = 'UYGUNLUK';
  const lw = ctx.measureText(lblText).width;
  const dotR = 3.5;
  const comboStart = sx + scoreBoxW / 2 - (lw + dotR * 2 + 7) / 2;
  ctx.beginPath();
  ctx.arc(comboStart + dotR, sy + 76.5, dotR, 0, Math.PI * 2);
  ctx.fillStyle = scoreDotColor(candidate.score, p);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.label2;
  ctx.fillText(lblText, comboStart + dotR * 2 + 7, sy + 77);
  setTracking(ctx, '0px');

  y += 132 + 22;

  // ==================== 2. BENTO KPI ŞERİDİ (4 SÜTUN) ====================
  const kpiGap = 12;
  const kpiW = (CONTENT_W - kpiGap * 3) / 4;
  const kpiH = 102;
  const sessionNote = isSplit ? `ders · ${candidate.sessions.length} oturum` : 'ders';
  const kpis = [
    { label: 'HACİM', value: String(candidate.volume), unit: 'kişi-ders' },
    { label: 'ORTALAMA', value: candidate.average.toFixed(1).replace('.', ','), unit: `/ ${totalMembers} kişi` },
    { label: 'KAPSAM', value: `${candidate.coveredClasses}/${candidate.totalClasses}`, unit: 'şube' },
    { label: 'TOPLAM SÜRE', value: String(candidate.periods.length), unit: sessionNote },
  ];

  kpis.forEach((k, i) => {
    const kx = PAD + i * (kpiW + kpiGap);
    strokeCard(ctx, kx, y, kpiW, kpiH, 18, p.card, p.hairline);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    setTracking(ctx, '0.09em');
    ctx.font = `600 11px ${FONT}`;
    ctx.fillStyle = p.label2;
    ctx.fillText(k.label, kx + 20, y + 18);
    setTracking(ctx, '-0.02em');
    ctx.font = `700 32px ${FONT}`;
    ctx.fillStyle = p.label;
    ctx.fillText(k.value, kx + 20, y + 38);
    setTracking(ctx, '0px');
    const vw = ctx.measureText(k.value).width;
    ctx.font = `500 14px ${FONT}`;
    ctx.fillStyle = p.label2;
    const inlineFits = vw + 8 + ctx.measureText(k.unit).width <= kpiW - 40;
    if (inlineFits) {
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(k.unit, kx + 20 + vw + 8, y + 66);
    } else {
      ctx.textBaseline = 'top';
      ctx.fillText(k.unit, kx + 20, y + 74);
    }
  });

  y += kpiH + 22;

  // ==================== 3. 2D KATILIM MATRİSİ ====================
  strokeCard(ctx, PAD, y, CONTENT_W, matrixCardH, 24, p.card, p.hairline);

  const mPadX = 24;
  const mInnerW = CONTENT_W - mPadX * 2; // 944px
  const mx = PAD + mPadX;

  // Matris üst şeridi
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  setTracking(ctx, '0.1em');
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = p.label2;
  ctx.fillText('KATILIM MATRİSİ  ·  ŞUBE × DERS SAATİ', mx, y + 28);
  setTracking(ctx, '0px');

  ctx.textAlign = 'right';
  ctx.font = `500 13px ${FONT}`;
  ctx.fillStyle = p.label2;
  const easePct = Math.round(candidate.easeRatio * 100);
  ctx.fillText(`Kolay izin oranı  %${easePct}`, mx + mInnerW, y + 28);

  // Matris üst ince ayırıcı
  ctx.fillStyle = p.hairline;
  ctx.fillRect(PAD, y + 54, CONTENT_W, 1);

  // Sütun geometrisi
  const colCount = matrix.periods.length;
  const labelColW = 128;
  const labelGap = 14;
  const hasLunchDiv = matrix.lunchAfterPeriod !== null;
  const lunchColW = hasLunchDiv ? 34 : 0;
  const cellGap = colCount > 8 ? 5 : 6;
  const gridAvailW = mInnerW - labelColW - labelGap - lunchColW - (colCount - 1) * cellGap;
  const cellW = gridAvailW / colCount;

  const colXs: number[] = [];
  let cursorX = mx + labelColW + labelGap;
  let lunchX = -1;
  const lunchStripW = lunchColW + cellGap - 10;
  matrix.periods.forEach((mp) => {
    colXs.push(cursorX);
    cursorX += cellW;
    if (hasLunchDiv && mp.period.index === matrix.lunchAfterPeriod) {
      lunchX = cursorX + 5;
      cursorX += cellGap + lunchColW;
    } else {
      cursorX += cellGap;
    }
  });

  // Sütun başlıkları (1. Ders .. 8. Ders + saatler)
  const headerTop = y + 54;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  setTracking(ctx, '0.08em');
  ctx.font = `600 11px ${FONT}`;
  ctx.fillStyle = p.label3;
  ctx.fillText('ŞUBE', mx, headerTop + 37);
  setTracking(ctx, '0px');

  matrix.periods.forEach((mp, i) => {
    const cx = colXs[i] + cellW / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `${mp.selected ? 700 : 500} ${colCount > 8 ? 13 : 14}px ${FONT}`;
    ctx.fillStyle = mp.selected ? p.label : p.label3;
    ctx.fillText(`${mp.period.index}. Ders`, cx, headerTop + 18);
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = mp.selected ? p.label2 : p.label3;
    ctx.fillText(mp.period.start, cx, headerTop + 40);
  });

  // Öğle arası dikey ayırıcı şeridi
  const rowsTop = headerTop + 74;
  const totalRowTop = rowsTop + matrixRowsH + 14;
  if (hasLunchDiv && lunchX > 0) {
    const stripW = lunchStripW;
    roundRectPath(ctx, lunchX, headerTop + 12, stripW, totalRowTop + 68 - (headerTop + 12), 10);
    ctx.fillStyle = p.lunchBg;
    ctx.fill();
    ctx.strokeStyle = p.lunchLine;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.save();
    ctx.translate(lunchX + stripW / 2, rowsTop + matrixRowsH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    setTracking(ctx, '0.14em');
    ctx.font = `600 11px ${FONT}`;
    ctx.fillStyle = p.lunchText;
    const lunchTag = matrix.lunchStart ? `ÖĞLE  ${matrix.lunchStart}` : 'ÖĞLE ARASI';
    ctx.fillText(lunchTag, 0, 0);
    setTracking(ctx, '0px');
    ctx.restore();
  }

  // Satırlar (Şube × Ders Saati)
  const codeFontSize = effectiveRowH < 56 ? 13 : colCount > 8 ? 13 : 15;
  const subFontSize = effectiveRowH < 56 ? 9.5 : 10.5;
  matrix.rows.forEach((row, rIdx) => {
    const ry = rowsTop + rIdx * (effectiveRowH + rowGap);

    // Sol şube etiketi
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const midY = ry + effectiveRowH / 2;
    ctx.font = `700 ${effectiveRowH < 56 ? 16 : 19}px ${FONT}`;
    ctx.fillStyle = p.label;
    ctx.fillText(row.className, mx, midY - (effectiveRowH < 56 ? 8 : 10));
    if (row.mandatory) {
      const cw = ctx.measureText(row.className).width;
      ctx.beginPath();
      ctx.arc(mx + cw + 9, midY - (effectiveRowH < 56 ? 8 : 10), 3.5, 0, Math.PI * 2);
      ctx.fillStyle = p.accent;
      ctx.fill();
    }
    ctx.font = `500 ${effectiveRowH < 56 ? 12 : 13}px ${FONT}`;
    ctx.fillStyle = p.label2;
    ctx.fillText(`${row.members} kişi`, mx, midY + (effectiveRowH < 56 ? 9 : 11));

    // Hücreler
    row.cells.forEach((cell, cIdx) => {
      const cx = colXs[cIdx];
      if (cell.status === 'outside') {
        strokeCard(ctx, cx, ry, cellW, effectiveRowH, 10, p.cellOut, p.cellOutBorder);
        return;
      }

      if (cell.status === 'attending') {
        strokeCard(ctx, cx, ry, cellW, effectiveRowH, 10, p.cellAtt, p.cellAttBorder);
        if (cell.easy) {
          // İzin kolaylığı yüksek derslerde sol üst köşede 4px zarif yeşil nokta
          ctx.beginPath();
          ctx.arc(cx + 10, ry + 10, 4, 0, Math.PI * 2);
          ctx.fillStyle = p.green;
          ctx.fill();
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `600 ${codeFontSize}px ${FONT}`;
        ctx.fillStyle = p.label;
        ctx.fillText(truncateToWidth(ctx, cell.code, cellW - 12), cx + cellW / 2, ry + effectiveRowH / 2 + 0.5);
        return;
      }

      // Korunan / FKB / Mat hücresi: düşük opaklıklı + ince çapraz taramalı
      drawHatchedTile(ctx, cx, ry, cellW, effectiveRowH, 10, p.cellProt, p.cellProtBorder, p.cellHatch);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const hasSub = Boolean(cell.subLabel);
      ctx.font = `600 ${Math.max(11, codeFontSize - 1)}px ${FONT}`;
      ctx.fillStyle = cell.hidden ? p.label2 : p.label3;
      ctx.fillText(
        truncateToWidth(ctx, cell.code, cellW - 10),
        cx + cellW / 2,
        hasSub ? ry + effectiveRowH / 2 - 8 : ry + effectiveRowH / 2,
      );
      if (hasSub) {
        ctx.font = `600 ${subFontSize}px ${FONT}`;
        ctx.fillStyle = cell.hidden ? p.orange : p.label3;
        ctx.fillText(
          truncateToWidth(ctx, cell.subLabel, cellW - 8),
          cx + cellW / 2,
          ry + effectiveRowH / 2 + 9,
        );
      }
    });
  });

  // Toplam satırı üst ayırıcı
  ctx.fillStyle = p.hairline;
  ctx.fillRect(mx, totalRowTop - 4, mInnerW, 1);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  setTracking(ctx, '0.09em');
  ctx.font = `600 11px ${FONT}`;
  ctx.fillStyle = p.label2;
  ctx.fillText('TOPLAM', mx, totalRowTop + 18);
  setTracking(ctx, '0px');
  ctx.font = `500 13px ${FONT}`;
  ctx.fillStyle = p.label3;
  ctx.fillText(`${totalMembers} üye`, mx, totalRowTop + 37);

  matrix.periods.forEach((mp, i) => {
    const cx = colXs[i];
    const ratio = totalMembers > 0 ? Math.min(1, mp.attendees / totalMembers) : 0;
    const isFull = totalMembers > 0 && mp.attendees === totalMembers;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `${mp.selected ? 700 : 500} 15px ${FONT}`;
    ctx.fillStyle = mp.selected ? (isFull ? p.green : p.label) : p.label3;
    ctx.fillText(`${mp.attendees}/${totalMembers}`, cx + cellW / 2, totalRowTop + 18);

    // Minimalist doluluk çubuğu
    const barW = cellW - 14;
    const barH = 5;
    const barX = cx + 7;
    const barY = totalRowTop + 44;
    roundRectPath(ctx, barX, barY, barW, barH, 3);
    ctx.fillStyle = p.barTrack;
    ctx.fill();

    if (ratio > 0) {
      const fw = Math.max(barH, Math.round(barW * ratio));
      roundRectPath(ctx, barX, barY, fw, barH, 3);
      ctx.fillStyle = !mp.selected ? p.label3 : isFull ? p.green : p.accent;
      ctx.fill();
    }
  });

  y += matrixCardH + 20;

  // ==================== 4. SADE FOOTER ====================
  const fy = y + 20;
  let fx = PAD;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  // Lejant: Katılım
  strokeCard(ctx, fx, fy - 7, 14, 14, 4, p.cellAtt, p.cellAttBorder);
  fx += 22;
  ctx.font = `500 14px ${FONT}`;
  ctx.fillStyle = p.label2;
  ctx.fillText('Katılım', fx, fy);
  fx += ctx.measureText('Katılım').width + 24;

  // Lejant: Kolay İzin
  ctx.beginPath();
  ctx.arc(fx + 5, fy, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = p.green;
  ctx.fill();
  fx += 18;
  ctx.fillStyle = p.label2;
  ctx.fillText('Kolay İzin', fx, fy);
  fx += ctx.measureText('Kolay İzin').width + 24;

  // Lejant: FKB/Mat Dersinde
  drawHatchedTile(ctx, fx, fy - 7, 14, 14, 4, p.cellProt, p.cellProtBorder, p.cellHatch);
  fx += 22;
  ctx.fillStyle = p.label2;
  ctx.fillText('FKB/Mat Dersinde', fx, fy);
  fx += ctx.measureText('FKB/Mat Dersinde').width + 24;

  if (matrix.hasHidden) {
    ctx.fillStyle = p.orange;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('Gizli Branş', fx, fy);
  }

  // Sağ alt: Program tarihi ve oluşturulma tarihi
  const created = formatTodayDot();
  const dateInfo = matrix.programDate
    ? `Program: ${matrix.programDate}  ·  Oluşturma: ${created}`
    : `Oluşturma: ${created}`;
  ctx.textAlign = 'right';
  ctx.font = `500 14px ${FONT}`;
  ctx.fillStyle = p.label2;
  ctx.fillText(dateInfo, PAD + CONTENT_W, fy);

  return canvas;
}

/** Öğle arası sıfır kayıp seçeneği için aynı Apple Keynote Bento dilinde 1080px (2x retina) kart üretir. */
export function renderLunchPoster(
  profile: ClubProfile,
  totalMembers: number,
  lunch: { start: string; end: string; afterPeriod: number },
  theme: PosterTheme,
  programDate = '',
): HTMLCanvasElement {
  const p = PALETTE[theme];
  const parts = profile.participants.filter((pt) => pt.members > 0);
  const pillH = 44;
  const pillGapX = 10;
  const pillGapY = 10;
  const pillPadX = 18;

  const mctx = document.createElement('canvas').getContext('2d')!;
  mctx.font = `600 18px ${FONT}`;
  const measured = parts.map((pt) => {
    const label = `${pt.className}  ·  ${pt.members} kişi`;
    return { label, width: Math.ceil(mctx.measureText(label).width) + pillPadX * 2 + 16 };
  });
  const pillRows = layoutPillRows(measured, CONTENT_W - 56, pillGapX);

  const listCardH = Math.max(
    180,
    76 + pillRows.length * pillH + Math.max(0, pillRows.length - 1) * pillGapY + 32,
  );
  const totalH = PAD + 132 + 22 + 104 + 22 + listCardH + 20 + 40 + PAD;
  const { canvas, ctx } = createRetinaCanvas(EXPORT_W, totalH);

  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, EXPORT_W, totalH);

  let y = PAD;

  // Hero
  const badgeW = 148;
  const badgeH = 104;
  setTracking(ctx, '0.11em');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `600 14px ${FONT}`;
  ctx.fillStyle = p.label2;
  ctx.fillText(truncateToWidth(ctx, `AAAL  ·  ${trUpper(profile.name || 'KULÜP')}`, CONTENT_W - badgeW - 24), PAD, y + 4);
  setTracking(ctx, '-0.03em');
  ctx.font = `700 54px ${FONT}`;
  ctx.fillStyle = p.label;
  ctx.fillText('Öğle Arası', PAD, y + 32);
  const lw = ctx.measureText('Öğle Arası').width;
  ctx.font = `500 48px ${FONT}`;
  ctx.fillStyle = p.green;
  ctx.fillText(`${lunch.start} – ${lunch.end}`, PAD + lw + 22, y + 37);
  setTracking(ctx, '0px');
  ctx.font = `500 18px ${FONT}`;
  ctx.fillStyle = p.label2;
  ctx.fillText(`${lunch.afterPeriod}. ve ${lunch.afterPeriod + 1}. ders arası  ·  Hafta içi her gün geçerlidir`, PAD, y + 100);

  strokeCard(ctx, PAD + CONTENT_W - badgeW, y + 10, badgeW, badgeH, 20, p.card, p.hairlineStrong);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  setTracking(ctx, '-0.025em');
  ctx.font = `700 40px ${FONT}`;
  ctx.fillStyle = p.label;
  ctx.fillText('0', PAD + CONTENT_W - badgeW / 2, y + 28);
  setTracking(ctx, '0.1em');
  ctx.font = `600 11px ${FONT}`;
  ctx.fillStyle = p.green;
  ctx.fillText('DERS KAYBI', PAD + CONTENT_W - badgeW / 2, y + 81);
  setTracking(ctx, '0px');

  y += 132 + 22;

  // 3 Bento KPI
  const kpiGap = 12;
  const kpiW = (CONTENT_W - kpiGap * 2) / 3;
  const kpis = [
    { label: 'KATILIM', value: `${totalMembers}/${totalMembers}`, unit: 'kişi' },
    { label: 'ŞUBE SAYISI', value: String(parts.length), unit: 'şube' },
    { label: 'DERS KAYBI', value: '0', unit: 'ders' },
  ];
  kpis.forEach((k, i) => {
    const kx = PAD + i * (kpiW + kpiGap);
    strokeCard(ctx, kx, y, kpiW, 104, 18, p.card, p.hairline);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    setTracking(ctx, '0.09em');
    ctx.font = `600 11px ${FONT}`;
    ctx.fillStyle = p.label2;
    ctx.fillText(k.label, kx + 22, y + 18);
    setTracking(ctx, '-0.02em');
    ctx.font = `700 34px ${FONT}`;
    ctx.fillStyle = p.label;
    ctx.fillText(k.value, kx + 22, y + 40);
    setTracking(ctx, '0px');
    const vw = ctx.measureText(k.value).width;
    ctx.font = `500 15px ${FONT}`;
    ctx.fillStyle = p.label2;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(k.unit, kx + 22 + vw + 8, y + 70);
  });

  y += 104 + 22;

  // Şubeler kartı
  strokeCard(ctx, PAD, y, CONTENT_W, listCardH, 24, p.card, p.hairline);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  setTracking(ctx, '0.1em');
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = p.label2;
  ctx.fillText('KATILAN ŞUBELER', PAD + 28, y + 30);
  setTracking(ctx, '0px');
  ctx.fillStyle = p.hairline;
  ctx.fillRect(PAD, y + 54, CONTENT_W, 1);

  let py = y + 76;
  ctx.font = `600 18px ${FONT}`;
  pillRows.forEach((row) => {
    let px = PAD + 28;
    row.forEach((item) => {
      strokeCard(ctx, px, py, item.width, pillH, 12, p.cellAtt, p.cellAttBorder);
      ctx.beginPath();
      ctx.arc(px + 18, py + pillH / 2, 4, 0, Math.PI * 2);
      ctx.fillStyle = p.green;
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.label;
      ctx.fillText(item.label, px + 30, py + pillH / 2 + 0.5);
      px += item.width + pillGapX;
    });
    py += pillH + pillGapY;
  });

  y += listCardH + 20;

  // Footer
  const fy = y + 20;
  ctx.beginPath();
  ctx.arc(PAD + 5, fy, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = p.green;
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `500 14px ${FONT}`;
  ctx.fillStyle = p.label2;
  ctx.fillText('Sıfır ders kaybı · Tüm seçili şubeler uygun', PAD + 18, fy);

  const created = formatTodayDot();
  ctx.textAlign = 'right';
  ctx.fillText(
    programDate ? `Program: ${formatDateDot(programDate)}  ·  Oluşturma: ${created}` : `Oluşturma: ${created}`,
    PAD + CONTENT_W,
    fy,
  );

  return canvas;
}

declare global {
  interface Window {
    AAALBridge?: {
      saveImage?: (base64Png: string, fileName: string) => string;
      saveFile?: (base64Data: string, fileName: string, mimeType: string) => string;
      saveAndShareFile?: (base64Data: string, fileName: string, mimeType: string) => string;
      setSystemBarTheme?: (dark: boolean) => void;
    };
  }
}

/**
 * Üretilen PNG görselini Android APK içinde yerel MediaStore köprüsüyle Galeriye,
 * normal tarayıcıda ise standart `<a download>` ile indirir.
 */
export async function savePosterCanvas(
  canvas: HTMLCanvasElement,
  fileName: string,
): Promise<SaveImageResult> {
  const safeName = fileName.endsWith('.png') ? fileName : `${fileName}.png`;
  const dataUrl = canvas.toDataURL('image/png');

  if (window.AAALBridge && typeof window.AAALBridge.saveImage === 'function') {
    try {
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      const raw = window.AAALBridge.saveImage(base64, safeName);
      return JSON.parse(raw) as SaveImageResult;
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Görsel kaydedilemedi.',
      };
    }
  }

  try {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = safeName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return { ok: true, location: safeName };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'İndirme başlatılamadı.',
    };
  }
}
