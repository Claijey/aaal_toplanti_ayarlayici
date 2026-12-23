import { categoryShort, SCI_LABEL } from '../lib/categories';
import type { Analysis, ClassSchedule } from '../lib/types';

interface SchedulePreviewViewProps {
  schedule: ClassSchedule;
  analysis: Analysis;
  showHeader?: boolean;
}

export function SchedulePreviewView({
  schedule,
  analysis,
  showHeader = false,
}: SchedulePreviewViewProps) {
  let maxCol = 8;
  schedule.grid.forEach((day) =>
    day.forEach((cell, idx) => {
      if (cell.length) maxCol = Math.max(maxCol, idx + 1);
    }),
  );
  maxCol = Math.min(maxCol, schedule.periods.length);

  const metaLine = [
    schedule.classTeacher && `Sınıf Öğrt.: ${schedule.classTeacher}`,
    schedule.date && `Tarih: ${schedule.date}`,
    `${schedule.totalHours} saat`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="space-y-4">
      {showHeader && (
        <div>
          <h3 className="text-[20px] font-bold tracking-[-0.02em] text-label">
            {schedule.name} Ders Programı
          </h3>
          {metaLine && <p className="tnum mt-0.5 text-[13px] text-label2">{metaLine}</p>}
        </div>
      )}

      <div className="surface-card overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left text-[11px]">
          <thead>
            <tr className="hairline-b">
              <th className="px-2.5 py-2.5 font-semibold text-label2">Gün</th>
              {schedule.periods.slice(0, maxCol).map((p) => (
                <th
                  key={p.index}
                  className="tnum px-1.5 py-2 text-center font-semibold text-label"
                >
                  <div>({p.index})</div>
                  <div className="text-[9px] font-normal text-label3">{p.start}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {schedule.days.slice(0, 5).map((dayName, dIdx) => (
              <tr key={dayName} className="hairline-b last:border-b-0">
                <td className="whitespace-nowrap px-2.5 py-2 font-semibold text-label">
                  {dayName.slice(0, 3)}
                </td>
                {schedule.periods.slice(0, maxCol).map((p, cIdx) => {
                  const cells = analysis.cells[schedule.name]?.[dIdx]?.[cIdx] ?? [];
                  return (
                    <td key={p.index} className="px-1 py-1.5 align-top">
                      {cells.length === 0 ? (
                        <div className="py-1 text-center text-label3/50">—</div>
                      ) : (
                        <div className="space-y-1">
                          {cells.map((e, k) => (
                            <div
                              key={`${e.code}-${k}`}
                              className="rounded-lg px-1.5 py-1.5 text-center"
                              style={{
                                background: e.isHiddenBranch ? 'var(--orange-soft)' : 'var(--fill)',
                              }}
                            >
                              <div className="truncate text-[10.5px] font-semibold text-label">
                                {e.code}
                              </div>
                              <div className="truncate text-[9px] text-label2">{e.teacher}</div>
                              {e.isHiddenBranch && e.effectiveBranch && (
                                <div className="text-[8.5px] font-semibold text-orange">
                                  Gizli {SCI_LABEL[e.effectiveBranch].slice(0, 3)}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div>
        <h4 className="mb-1.5 px-1 text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
          Ders ve Öğretmenler ({schedule.lessons.length})
        </h4>
        <div className="surface-card group-divider">
          {schedule.lessons.map((l) => {
            const hiddenRec = analysis.hidden.find(
              (h) => h.className === schedule.name && h.code === l.code,
            );
            const sampleCell = analysis.cells[schedule.name]
              ?.flatMap((d) => d.flat())
              .find((c) => c.code === l.code);
            return (
              <div
                key={`${l.no}-${l.code}`}
                className="flex items-start justify-between gap-2 px-4 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[14px] font-semibold text-label">{l.code}</span>
                    {hiddenRec ? (
                      <span
                        className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-orange"
                        style={{ background: 'var(--orange-soft)' }}
                      >
                        Gizli {SCI_LABEL[hiddenRec.branch]}
                      </span>
                    ) : sampleCell ? (
                      <span className="rounded-md bg-fill px-1.5 py-0.5 text-[10px] font-medium text-label2">
                        {categoryShort(sampleCell.category)}
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[12px] text-label2">{l.name}</div>
                  <div className="text-[12px] text-label3">{l.teachers.join(', ')}</div>
                </div>
                <span className="tnum shrink-0 text-[12px] font-semibold text-label2">
                  {l.hours} sa
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
