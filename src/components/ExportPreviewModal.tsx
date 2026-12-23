import { useEffect, useMemo, useState } from 'react';
import { Check, Download, X } from 'lucide-react';
import {
  savePosterCanvas,
  type PosterTheme,
} from '../lib/summaryImage';

interface ExportPreviewModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  fileName: string;
  renderCanvas: (theme: PosterTheme) => HTMLCanvasElement;
}

function detectDefaultTheme(): PosterTheme {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
    return 'light';
  }
  return 'dark';
}

export function ExportPreviewModal({
  open,
  onClose,
  title = 'Paylaşım Kartı',
  fileName,
  renderCanvas,
}: ExportPreviewModalProps) {
  const [theme, setTheme] = useState<PosterTheme>(() => detectDefaultTheme());
  const [saveState, setSaveState] = useState<{
    status: 'idle' | 'saving' | 'ok' | 'err';
    note?: string;
  }>({ status: 'idle' });

  useEffect(() => {
    if (open) {
      setTheme(detectDefaultTheme());
      setSaveState({ status: 'idle' });
    }
  }, [open, fileName]);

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
      const canvas = renderCanvas(theme);
      return {
        canvas,
        url: canvas.toDataURL('image/png'),
        width: canvas.width,
        height: canvas.height,
      };
    } catch {
      return null;
    }
  }, [open, renderCanvas, theme]);

  if (!open) return null;

  const handleDownload = async () => {
    if (!rendered) return;
    setSaveState({ status: 'saving' });
    const res = await savePosterCanvas(rendered.canvas, fileName);
    if (res.ok) {
      setSaveState({ status: 'ok', note: res.location });
      setTimeout(() => {
        setSaveState((prev) => (prev.status === 'ok' ? { status: 'idle' } : prev));
      }, 3200);
    } else {
      setSaveState({ status: 'err', note: res.error || 'Görsel kaydedilemedi.' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="backdrop-enter fixed inset-0"
        style={{ background: 'rgba(0,0,0,0.72)' }}
        onClick={onClose}
      />

      <div
        className="relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-[22px] bg-bg"
        style={{ border: '0.5px solid var(--sep)' }}
      >
        {/* Başlık */}
        <div className="hairline-b flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-[16px] font-semibold text-label">{title}</h2>
            {rendered && (
              <p className="tnum text-[11px] text-label2">
                {rendered.width} × {rendered.height} px · 2x Retina PNG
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

        {/* Tema seçici */}
        <div className="px-4 pt-3 pb-2">
          <div className="grid grid-cols-2 rounded-xl bg-fill p-1">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`rounded-lg py-2 text-[13px] font-semibold transition-colors ${
                theme === 'dark' ? 'bg-card text-label' : 'text-label2'
              }`}
            >
              Koyu (Obsidian)
            </button>
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`rounded-lg py-2 text-[13px] font-semibold transition-colors ${
                theme === 'light' ? 'bg-card text-label' : 'text-label2'
              }`}
            >
              Açık (Editorial Light)
            </button>
          </div>
        </div>

        {/* Anlık poster önizlemesi */}
        <div className="flex flex-1 items-center justify-center overflow-auto px-4 py-2">
          {rendered ? (
            <img
              src={rendered.url}
              alt={`${title} önizleme`}
              className="block max-h-[58vh] w-auto max-w-full rounded-xl object-contain"
              style={{
                border:
                  theme === 'dark'
                    ? '1px solid rgba(255,255,255,0.12)'
                    : '1px solid rgba(0,0,0,0.09)',
              }}
            />
          ) : (
            <div className="py-12 text-[13px] text-label2">Önizleme oluşturulamadı.</div>
          )}
        </div>

        {/* İndirme butonu */}
        <div className="hairline-t space-y-1.5 bg-card px-4 py-3">
          <button
            type="button"
            disabled={!rendered || saveState.status === 'saving'}
            onClick={handleDownload}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3 text-[15px] font-semibold text-white active:opacity-80 disabled:opacity-50"
          >
            {saveState.status === 'ok' ? (
              <Check size={17} strokeWidth={1.75} />
            ) : (
              <Download size={17} strokeWidth={1.75} />
            )}
            {saveState.status === 'saving'
              ? 'Kaydediliyor...'
              : saveState.status === 'ok'
                ? 'Görsel İndirildi'
                : 'PNG Olarak İndir'}
          </button>
          {saveState.status === 'ok' && saveState.note && (
            <p className="truncate text-center text-[11px] font-medium" style={{ color: 'var(--green)' }}>
              Kaydedildi: {saveState.note}
            </p>
          )}
          {saveState.status === 'err' && saveState.note && (
            <p className="truncate text-center text-[11px] font-medium" style={{ color: 'var(--red)' }}>
              {saveState.note}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
