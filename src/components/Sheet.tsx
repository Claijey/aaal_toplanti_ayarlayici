import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerRight?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

export function Sheet({ open, onClose, title, subtitle, headerRight, footer, children }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="backdrop-enter fixed inset-0"
        style={{ background: 'var(--sheet-backdrop)' }}
        onClick={onClose}
      />
      <div
        className="sheet-enter relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-[24px] bg-bg md:rounded-[22px]"
        style={{
          border: '1px solid var(--sep)',
          paddingBottom: 'max(0px, env(safe-area-inset-bottom))',
        }}
      >
        {/* iOS grabber çizgisi */}
        <div className="flex justify-center pb-1 pt-2.5 md:hidden">
          <div className="h-[4px] w-9 rounded-full" style={{ background: 'var(--sep-strong)' }} />
        </div>
        <div className="hairline-b flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[17px] font-semibold tracking-[-0.02em] text-label">
              {title}
            </h2>
            {subtitle && <p className="tnum mt-0.5 truncate text-[12px] text-label2">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerRight}
            <button
              type="button"
              onClick={onClose}
              className="press-scale flex h-11 w-11 -mr-1.5 items-center justify-center rounded-full text-label2 hover:bg-hover"
              aria-label="Kapat"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-fill">
                <X size={16} strokeWidth={1.75} />
              </span>
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {footer && (
          <div className="hairline-t bg-card px-4 py-3" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
