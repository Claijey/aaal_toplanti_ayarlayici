import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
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
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey, true);
    };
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

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Resmi Dilekçe A4 PNG Önizleme"
    >
      <div
        className="backdrop-enter fixed inset-0"
        style={{ background: 'var(--sheet-backdrop)' }}
        onClick={onClose}
      />

      <div
        className="sheet-enter relative z-10 flex max-h-[93vh] w-full max-w-xl flex-col overflow-hidden rounded-t-[24px] bg-bg md:rounded-[22px]"
        style={{ border: '1px solid var(--sep)' }}
      >
        {/* iOS Grabber */}
        <div className="flex justify-center pb-1 pt-2.5 md:hidden">
          <div className="h-[4px] w-9 rounded-full" style={{ background: 'var(--sep-strong)' }} />
        </div>

        <div className="hairline-b flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-[17px] font-semibold tracking-[-0.02em] text-label">
              Resmi Dilekçe Önizleme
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
            className="press-scale -mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-label2 hover:bg-hover"
            aria-label="Önizlemeyi kapat"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-fill">
              <X size={16} strokeWidth={1.75} />
            </span>
          </button>
        </div>

        {/* Her zaman beyaz A4 kağıt önizlemesi */}
        <div className="flex flex-1 items-center justify-center overflow-auto bg-fill/60 p-4">
          {rendered ? (
            <img
              src={rendered.url}
              alt="Resmi A4 dilekçe önizleme"
              className="block max-h-[60vh] w-auto max-w-full rounded-[4px] bg-white object-contain"
              style={{ border: '1px solid rgba(0,0,0,0.16)' }}
            />
          ) : (
            <div className="py-12 text-[13px] text-label2">Önizleme oluşturulamadı.</div>
          )}
        </div>

        <div
          className="hairline-t space-y-2 bg-card px-4 py-3"
          style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
        >
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!rendered || busy}
              onClick={() => handleAction(false)}
              className="press-scale flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-accent text-[14px] font-semibold text-white disabled:opacity-50"
            >
              <Download size={16} strokeWidth={1.75} />
              {busy ? 'Kaydediliyor...' : 'PNG İndir'}
            </button>
            <button
              type="button"
              disabled={!rendered || busy}
              onClick={() => handleAction(true)}
              className="press-scale flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-fill text-[14px] font-semibold text-label disabled:opacity-50"
            >
              <Share2 size={16} strokeWidth={1.75} />
              Paylaş
            </button>
          </div>
          {status.kind !== 'idle' && status.text && (
            <p
              className={`flex items-center justify-center gap-1 text-center text-[12px] font-medium ${
                status.kind === 'ok' ? 'text-green' : 'text-red'
              }`}
            >
              {status.kind === 'ok' && <Check size={14} strokeWidth={1.75} />}
              <span className="truncate">{status.text}</span>
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
