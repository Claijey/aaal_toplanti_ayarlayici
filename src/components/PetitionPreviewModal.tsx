import { useEffect, useMemo, useState } from 'react';
import { Check, Download, Share2, X } from 'lucide-react';
import type { DocxTemplateData } from '../lib/docxEngine';
import {
  buildPetitionPngFileName,
  renderPetitionPngCanvas,
  saveOrSharePetitionPng,
} from '../lib/petitionPng';

interface PetitionPreviewModalProps {
  open: boolean;
  onClose: () => void;
  data: DocxTemplateData;
}

export function PetitionPreviewModal({ open, onClose, data }: PetitionPreviewModalProps) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: 'idle' | 'ok' | 'err'; text?: string }>({
    kind: 'idle',
  });

  useEffect(() => {
    if (open) setStatus({ kind: 'idle' });
  }, [open, data]);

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
      const canvas = renderPetitionPngCanvas(data);
      return {
        canvas,
        url: canvas.toDataURL('image/png'),
        width: canvas.width,
        height: canvas.height,
      };
    } catch {
      return null;
    }
  }, [open, data]);

  if (!open) return null;

  const fileName = buildPetitionPngFileName(data.tarih);

  const handleAction = async (share: boolean) => {
    if (!rendered) return;
    setBusy(true);
    try {
      const res = await saveOrSharePetitionPng(rendered.canvas, fileName, share);
      setStatus(
        res.ok
          ? {
              kind: 'ok',
              text: share && res.shared
                ? `Kaydedildi ve paylaşıldı: ${res.location}`
                : `Kaydedildi: ${res.location}`,
            }
          : { kind: 'err', text: res.error || 'PNG kaydedilemedi.' },
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Resmi Dilekçe A4 PNG Önizleme"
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
              Resmi Dilekçe Önizleme (PNG)
            </h2>
            {rendered && (
              <p className="tnum text-[11px] text-label2">
                {rendered.width} × {rendered.height} px · 2x Retina · Beyaz A4
              </p>
            )}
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

        {/* Her zaman beyaz A4 kağıt önizlemesi */}
        <div className="flex flex-1 items-center justify-center overflow-auto bg-fill/60 p-3">
          {rendered ? (
            <img
              src={rendered.url}
              alt="Resmi A4 dilekçe önizleme"
              className="block max-h-[62vh] w-auto max-w-full rounded bg-white object-contain"
              style={{ border: '0.5px solid rgba(0,0,0,0.18)' }}
            />
          ) : (
            <div className="py-12 text-[13px] text-label2">Önizleme oluşturulamadı.</div>
          )}
        </div>

        <div className="hairline-t space-y-2 bg-card px-4 py-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!rendered || busy}
              onClick={() => handleAction(false)}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-accent py-2.5 text-[14px] font-semibold text-white active:opacity-80 disabled:opacity-50"
            >
              <Download size={16} strokeWidth={1.75} />
              {busy ? 'Kaydediliyor...' : 'PNG İndir'}
            </button>
            <button
              type="button"
              disabled={!rendered || busy}
              onClick={() => handleAction(true)}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-fill py-2.5 text-[14px] font-semibold text-label active:opacity-75 disabled:opacity-50"
            >
              <Share2 size={16} strokeWidth={1.75} />
              Paylaş
            </button>
          </div>
          {status.kind !== 'idle' && status.text && (
            <p
              className="flex items-center justify-center gap-1 text-center text-[11px] font-medium"
              style={{ color: status.kind === 'ok' ? 'var(--green)' : 'var(--red)' }}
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
