import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Download, FileDown, X } from 'lucide-react';
import {
  A4_H,
  A4_W,
  renderActivityA4Pages,
  saveA4Pdf,
  saveA4Png,
} from '../lib/activityDocument';
import type { ActivityReport } from '../lib/activity';
import { buildPosterFileName } from '../lib/summaryImage';
import type { ActivityReportMeta, Candidate } from '../lib/types';

interface ActivityExportModalProps {
  open: boolean;
  onClose: () => void;
  report: ActivityReport;
  meta: ActivityReportMeta;
  candidate: Candidate;
  clubName: string;
}

export function ActivityExportModal({
  open,
  onClose,
  report,
  meta,
  candidate,
  clubName,
}: ActivityExportModalProps) {
  const [pageIdx, setPageIdx] = useState(0);
  const [status, setStatus] = useState<{ kind: 'idle' | 'ok' | 'err'; text?: string }>({
    kind: 'idle',
  });

  useEffect(() => {
    if (open) {
      setPageIdx(0);
      setStatus({ kind: 'idle' });
    }
  }, [open, candidate.key, meta.includeBlockedColumn, report.totalStudents]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  const rendered = useMemo(() => {
    if (!open) return null;
    try {
      const canvases = renderActivityA4Pages(report, meta, candidate, clubName);
      const urls = canvases.map((c) => c.toDataURL('image/png'));
      return { canvases, urls };
    } catch {
      return null;
    }
  }, [open, report, meta, candidate, clubName]);

  if (!open) return null;

  const totalPages = rendered?.canvases.length ?? 0;
  const safeIdx = Math.min(pageIdx, Math.max(0, totalPages - 1));
  const baseName = buildPosterFileName(clubName, 'faaliyet_izin', meta.date || candidate.dayName).replace(
    /\.png$/,
    '',
  );

  const handleSavePng = async () => {
    if (!rendered) return;
    const pageSuffix = totalPages > 1 ? `_s${safeIdx + 1}` : '';
    const res = await saveA4Png(rendered.canvases[safeIdx], `${baseName}${pageSuffix}.png`);
    setStatus(
      res.ok
        ? { kind: 'ok', text: `PNG kaydedildi: ${res.location}` }
        : { kind: 'err', text: res.error || 'PNG kaydedilemedi.' },
    );
  };

  const handleSavePdf = () => {
    if (!rendered) return;
    const res = saveA4Pdf(rendered.canvases, `${baseName}.pdf`);
    setStatus(
      res.ok
        ? { kind: 'ok', text: `PDF indirildi: ${res.location}` }
        : { kind: 'err', text: res.error || 'PDF oluşturulamadı.' },
    );
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Resmi A4 Belge Önizleme"
    >
      <div
        className="backdrop-enter fixed inset-0"
        style={{ background: 'rgba(0,0,0,0.72)' }}
        onClick={onClose}
      />

      <div
        className="relative z-10 flex max-h-[94vh] w-full max-w-xl flex-col overflow-hidden rounded-[22px] bg-bg"
        style={{ border: '0.5px solid var(--sep)' }}
      >
        <div className="hairline-b flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-[16px] font-semibold text-label">
              Resmi A4 Faaliyet Çizelgesi
            </h2>
            <p className="tnum text-[11px] text-label2">
              {A4_W} × {A4_H} px · {totalPages} sayfa · Beyaz resmi şablon
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-fill text-label2 active:opacity-70"
            aria-label="Önizlemeyi kapat"
          >
            <X size={17} strokeWidth={1.75} />
          </button>
        </div>

        {/* Sayfa seçici */}
        {totalPages > 1 && (
          <div className="hairline-b flex items-center justify-between bg-card px-4 py-2">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg bg-fill px-2.5 py-1 text-[12px] font-medium text-label disabled:opacity-35"
            >
              <ChevronLeft size={14} strokeWidth={1.75} />
              Önceki
            </button>
            <span className="tnum text-[12px] font-semibold text-label">
              Sayfa {safeIdx + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safeIdx >= totalPages - 1}
              onClick={() => setPageIdx((p) => Math.min(totalPages - 1, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg bg-fill px-2.5 py-1 text-[12px] font-medium text-label disabled:opacity-35"
            >
              Sonraki
              <ChevronRight size={14} strokeWidth={1.75} />
            </button>
          </div>
        )}

        {/* Önizleme */}
        <div className="flex flex-1 items-center justify-center overflow-auto bg-fill/50 p-3">
          {rendered ? (
            <img
              src={rendered.urls[safeIdx]}
              alt={`Resmi A4 sayfa ${safeIdx + 1}`}
              className="block max-h-[60vh] w-auto max-w-full rounded-lg bg-white object-contain"
              style={{ border: '0.5px solid var(--sep)' }}
            />
          ) : (
            <div className="py-12 text-[13px] text-label2">Belge oluşturulamadı.</div>
          )}
        </div>

        {/* İndirme aksiyonları */}
        <div className="hairline-t space-y-2 bg-card px-4 py-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!rendered}
              onClick={handleSavePng}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-accent py-2.5 text-[14px] font-semibold text-white active:opacity-80 disabled:opacity-50"
            >
              <Download size={16} strokeWidth={1.75} />
              {totalPages > 1 ? `PNG (S.${safeIdx + 1})` : 'A4 PNG İndir'}
            </button>
            <button
              type="button"
              disabled={!rendered}
              onClick={handleSavePdf}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-fill py-2.5 text-[14px] font-semibold text-label active:opacity-75 disabled:opacity-50"
            >
              <FileDown size={16} strokeWidth={1.75} />
              A4 PDF İndir
            </button>
          </div>

          {status.kind !== 'idle' && status.text && (
            <p
              className="flex items-center justify-center gap-1 text-center text-[11px] font-medium"
              style={{ color: status.kind === 'ok' ? 'var(--green)' : 'var(--orange)' }}
            >
              {status.kind === 'ok' && <Check size={13} strokeWidth={1.75} />}
              <span className="truncate">{status.text}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
