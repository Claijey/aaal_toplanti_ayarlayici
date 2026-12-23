import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileDown, Image as ImageIcon, Share2 } from 'lucide-react';
import type { DocxTemplateData } from '../lib/docxEngine';
import {
  buildPetitionPngFileName,
  renderPetitionPngCanvas,
  saveOrSharePetitionPng,
} from '../lib/petitionPng';

interface PetitionPreviewViewProps {
  data: DocxTemplateData;
  docxBusy: boolean;
  docxStatus: { kind: 'ok' | 'err'; text: string } | null;
  copied: boolean;
  onDownloadDocx: () => void;
  onShareDocx: () => void;
  onCopyText: () => void;
}

/**
 * Tablet (iPadOS) sağ panelde canlı beyaz A4 dilekçe önizlemesi ve indirme aksiyonları.
 * Koyu modda bile belge her zaman tam beyaz (#FFFFFF) A4 kağıt üzerine siyah mürekkep görünür.
 */
export function PetitionPreviewView({
  data,
  docxBusy,
  docxStatus,
  copied,
  onDownloadDocx,
  onShareDocx,
  onCopyText,
}: PetitionPreviewViewProps) {
  const [pngBusy, setPngBusy] = useState(false);
  const [pngStatus, setPngStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setPngStatus(null);
  }, [data]);

  const rendered = useMemo(() => {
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
  }, [data]);

  const handleDownloadPng = async () => {
    if (!rendered) return;
    setPngBusy(true);
    setPngStatus(null);
    try {
      const fileName = buildPetitionPngFileName(data.tarih);
      const res = await saveOrSharePetitionPng(rendered.canvas, fileName, false);
      setPngStatus(
        res.ok
          ? { kind: 'ok', text: `PNG kaydedildi: ${res.location}` }
          : { kind: 'err', text: res.error || 'PNG kaydedilemedi.' },
      );
    } finally {
      setPngBusy(false);
    }
  };

  const activeStatus = pngStatus ?? docxStatus;

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <div>
          <h3 className="text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
            Resmi Dilekçe Önizleme (A4)
          </h3>
        </div>
        {rendered && (
          <span className="tnum text-[11px] text-label3">
            {rendered.width} × {rendered.height} px · 2x
          </span>
        )}
      </div>

      {/* Her zaman beyaz A4 kağıt */}
      <div className="surface-card flex items-center justify-center bg-fill/60 p-4">
        {rendered ? (
          <img
            src={rendered.url}
            alt="Resmi A4 dilekçe canlı önizleme"
            className="block max-h-[60vh] w-auto max-w-full rounded-[4px] bg-white object-contain"
            style={{ border: '1px solid rgba(0,0,0,0.14)' }}
          />
        ) : (
          <div className="py-16 text-[13px] text-label2">Önizleme oluşturulamadı.</div>
        )}
      </div>

      {/* Çıktı aksiyonları */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={docxBusy}
            onClick={onDownloadDocx}
            className="press-scale flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-accent px-3 text-[14px] font-semibold text-white disabled:opacity-50"
          >
            <FileDown size={17} strokeWidth={1.75} />
            <span>{docxBusy ? 'Hazırlanıyor...' : '.docx İndir'}</span>
          </button>
          <button
            type="button"
            disabled={!rendered || pngBusy}
            onClick={handleDownloadPng}
            className="press-scale flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-card px-3 text-[14px] font-semibold text-label disabled:opacity-50"
            style={{ border: '1px solid var(--sep)' }}
          >
            <ImageIcon size={17} strokeWidth={1.75} />
            <span>{pngBusy ? 'Kaydediliyor...' : 'PNG İndir'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={docxBusy}
            onClick={onShareDocx}
            className="press-scale flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-fill px-3 text-[13px] font-medium text-label disabled:opacity-50"
          >
            <Share2 size={15} strokeWidth={1.75} />
            <span>Paylaş (.docx)</span>
          </button>
          <button
            type="button"
            onClick={onCopyText}
            className="press-scale flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-fill px-3 text-[13px] font-medium text-label"
          >
            {copied ? (
              <Check size={15} strokeWidth={1.75} className="text-green" />
            ) : (
              <Copy size={15} strokeWidth={1.75} />
            )}
            <span>{copied ? 'Kopyalandı' : 'Metni Kopyala'}</span>
          </button>
        </div>

        {activeStatus && (
          <p
            className={`text-center text-[12px] font-medium ${
              activeStatus.kind === 'ok' ? 'text-green' : 'text-red'
            }`}
          >
            {activeStatus.text}
          </p>
        )}
      </div>
    </div>
  );
}
