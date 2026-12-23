import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyPlainText } from '../lib/activityDocument';
import { TEMPLATE_TAGS } from '../lib/docxEngine';
import { Sheet } from './Sheet';

interface TemplateTagsModalProps {
  open: boolean;
  onClose: () => void;
}

export function TemplateTagsModal({ open, onClose }: TemplateTagsModalProps) {
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  const generalTags = TEMPLATE_TAGS.filter((t) => t.scope === 'general');
  const loopTags = TEMPLATE_TAGS.filter((t) => t.scope === 'loop');

  const handleCopy = async (tag: string) => {
    const ok = await copyPlainText(tag);
    if (ok) {
      setCopiedTag(tag);
      setTimeout(() => setCopiedTag((prev) => (prev === tag ? null : prev)), 1400);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Şablon Etiketleri"
      subtitle="Kendi .docx şablonunuzu hazırlarken kullanabileceğiniz değişkenler"
    >
      <div className="space-y-4">
        <p className="px-1 text-[13px] leading-snug text-label2">
          Bir etikete dokunarak panoya kopyalayabilirsiniz. Öğrenci satırında yalnızca tek bir şablon satırı bırakıp ilk hücreyi{' '}
          <span className="font-mono text-[12px] text-label">{'{#ogrenciler}'}</span> ile açın ve son hücreyi{' '}
          <span className="font-mono text-[12px] text-label">{'{/ogrenciler}'}</span> ile kapatın.
        </p>

        <div>
          <h3 className="mb-1.5 px-1 text-[12px] font-medium uppercase tracking-wide text-label2">
            Üst ve Alt Bilgiler
          </h3>
          <div className="inset-card group-divider">
            {generalTags.map((item) => (
              <button
                key={item.tag}
                type="button"
                onClick={() => handleCopy(item.tag)}
                className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left active:bg-fill/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[13px] font-semibold text-accent">{item.tag}</div>
                  <div className="mt-0.5 text-[12px] text-label2">{item.desc}</div>
                </div>
                <span className="shrink-0 text-label2">
                  {copiedTag === item.tag ? (
                    <Check size={15} strokeWidth={1.75} style={{ color: 'var(--green)' }} />
                  ) : (
                    <Copy size={15} strokeWidth={1.75} />
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <h3 className="mb-1.5 px-1 text-[12px] font-medium uppercase tracking-wide text-label2">
            Öğrenci Tablosu Döngü Etiketleri
          </h3>
          <div className="inset-card group-divider">
            {loopTags.map((item) => (
              <button
                key={item.tag}
                type="button"
                onClick={() => handleCopy(item.tag)}
                className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left active:bg-fill/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[13px] font-semibold text-accent">{item.tag}</div>
                  <div className="mt-0.5 text-[12px] text-label2">{item.desc}</div>
                </div>
                <span className="shrink-0 text-label2">
                  {copiedTag === item.tag ? (
                    <Check size={15} strokeWidth={1.75} style={{ color: 'var(--green)' }} />
                  ) : (
                    <Copy size={15} strokeWidth={1.75} />
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
