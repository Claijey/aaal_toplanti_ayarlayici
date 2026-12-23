import { useEffect, type ReactNode } from 'react';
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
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
        className="sheet-enter relative z-10 flex max-h-[90vh] w-full max-w-xl flex-col rounded-t-[20px] bg-bg sm:rounded-[20px]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex justify-center pt-2 pb-1 sm:hidden">
          <div className="h-1 w-9 rounded-full bg-sep" />
        </div>
        <div className="hairline-b flex items-start justify-between gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[17px] font-semibold tracking-tight text-label">{title}</h2>
            {subtitle && <p className="tnum mt-0.5 text-[13px] text-label2">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerRight}
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-fill text-label2 active:opacity-70"
              aria-label="Kapat"
            >
              <X size={17} strokeWidth={1.75} />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3">{children}</div>
        {footer && <div className="hairline-t bg-card px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}
