import { Fragment } from 'react';

export interface ScreenTimeDatum {
  index: number;
  label?: string;
  attendees: number;
  selected?: boolean;
}

interface ScreenTimeChartProps {
  data: ScreenTimeDatum[];
  totalMembers: number;
  lunchAfterPeriod?: number | null;
  compact?: boolean;
}

/**
 * Apple Ekran Süresi tarzı ince kılavuz çizgili, yüksekliği katılımla orantılı
 * dikey sütun grafiği ve 5–6. ders arasında kesikli "Öğle" ayırıcısı.
 */
export function ScreenTimeChart({
  data,
  totalMembers,
  lunchAfterPeriod = null,
  compact = false,
}: ScreenTimeChartProps) {
  if (!data.length) return null;

  const heightClass = compact ? 'h-12' : 'h-24';
  const maxVal = Math.max(1, totalMembers);

  return (
    <div className="isolate select-none" aria-hidden="true">
      <div className="relative flex items-end gap-1.5">
        {/* Yatay kılavuz çizgileri */}
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 ${heightClass} flex flex-col justify-between`}
        >
          <span className="block w-full" style={{ borderTop: '1px dashed var(--guide)' }} />
          <span className="block w-full" style={{ borderTop: '1px dashed var(--guide)' }} />
          <span className="block w-full" style={{ borderTop: '1px solid var(--sep)' }} />
        </div>

        {data.map((d, i) => {
          const isSelected = d.selected !== false;
          const pct = Math.max(0, Math.min(100, (d.attendees / maxVal) * 100));
          const barHeight = d.attendees > 0 ? Math.max(10, Math.round(pct)) : 3;
          const isFull = d.attendees >= maxVal && maxVal > 0;
          const barColor = !isSelected
            ? 'var(--sep-strong)'
            : isFull
              ? 'var(--green)'
              : 'var(--accent)';

          const showLunchAfter =
            lunchAfterPeriod !== null &&
            d.index === lunchAfterPeriod &&
            i < data.length - 1;

          return (
            <Fragment key={d.index}>
              <div className="relative z-[1] flex min-w-0 flex-1 flex-col items-center">
                <div className={`flex w-full items-end justify-center ${heightClass}`}>
                  <div
                    className={`rounded-t-[4px] rounded-b-[1px] ${
                      compact ? 'w-[10px] max-w-[60%]' : 'w-[18px] max-w-[58%]'
                    }`}
                    style={{
                      height: `${barHeight}%`,
                      backgroundColor: barColor,
                      opacity: isSelected ? 1 : 0.45,
                      transition: 'height 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                </div>
                <span
                  className={`tnum mt-1.5 text-[10px] font-medium ${
                    isSelected ? 'text-label2' : 'text-label3'
                  }`}
                >
                  {d.label ?? d.index}
                </span>
              </div>

              {showLunchAfter && (
                <div className="relative z-[1] flex shrink-0 flex-col items-center px-0.5">
                  <div
                    className={`w-0 ${heightClass}`}
                    style={{ borderLeft: '1px dashed var(--sep-strong)' }}
                  />
                  <span className="mt-1.5 text-[9px] font-medium uppercase tracking-wide text-label3">
                    Öğle
                  </span>
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
