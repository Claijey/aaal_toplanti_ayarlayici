import { categoryShort, SCI_LABEL } from '../lib/categories';
import type { Analysis, ClassSchedule } from '../lib/types';
import { Sheet } from './Sheet';

interface SchedulePreviewSheetProps {
  schedule: ClassSchedule | null;
  analysis: Analysis;
  onClose: () => void;
}

export function SchedulePreviewSheet({
  schedule,
  analysis,
  onClose,
}: SchedulePreviewSheetProps) {
  if (!schedule) return null;

  let maxCol = 8;
  schedule.grid.forEach((day) =>
    day.forEach((cell, idx) => {
      if (cell.length) maxCol = Math.max(maxCol, idx + 1);
    }),
  );
  maxCol = Math.min(maxCol, schedule.periods.length);

  return (
    <Sheet
      open={Boolean(schedule)}
      onClose={onClose}
      title={`${schedule.name} Ders Programı`}
      subtitle={[
        schedule.classTeacher && `Sınıf Öğrt.: ${schedule.classTeacher}`,
        schedule.date && `Tarih: ${schedule.date}`,
        `${schedule.totalHours} saat`,
      ]
        .filter(Boolean)
        .join(' · ')}
    >
      <div className="space-y-4">
        <div className="inset-card overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-[11px]">
            <thead>
              <tr className="hairline-b bg-fill/60">
                <th className="px-2 py-2 font-semibold text-label2">Gün</th>
                {schedule.periods.slice(0, maxCol).map((p) => (
                  <th key={p.index} className="tnum px-1.5 py-2 text-center font-semibold text-label">
                    <div>({p.index})</div>
                    <div className="text-[9px] font-normal text-label2">
                      {p.start}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {schedule.days.slice(0, 5).map((dayName, dIdx) => (
                <tr key={dayName} className="hairline-b last:border-b-0">
                  <td className="whitespace-nowrap px-2 py-2 font-semibold text-label">
                    {dayName.slice(0, 3)}
                  </td>
                  {schedule.periods.slice(0, maxCol).map((p, cIdx) => {
                    const cells = analysis.cells[schedule.name]?.[dIdx]?.[cIdx] ?? [];
                    return (
                      <td key={p.index} className="px-1 py-1.5 align-top">
                        {cells.length === 0 ? (
                          <div className="text-center text-label2/50">—</div>
                        ) : (
                          <div className="space-y-1">
                            {cells.map((e, k) => (
                              <div
                                key={`${e.code}-${k}`}
                                className="rounded-md px-1 py-1 text-center"
                                style={{
                                  background: 'var(--fill)',
                                  border: e.isHiddenBranch
                                    ? '0.5px solid var(--orange)'
                                    : undefined,
                                }}
                              >
                                <div className="truncate font-semibold text-label">{e.code}</div>
                                <div className="truncate text-[9px] text-label2">
                                  {e.teacher}
                                </div>
                                {e.isHiddenBranch && e.effectiveBranch && (
                                  <div
                                    className="text-[9px] font-semibold"
                                    style={{ color: 'var(--orange)' }}
                                  >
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

        {/* Ders listesi */}
        <div>
          <h3 className="mb-1.5 px-1 text-[12px] font-medium uppercase tracking-wide text-label2">
            Ders ve Öğretmenler ({schedule.lessons.length})
          </h3>
          <div className="inset-card group-divider">
            {schedule.lessons.map((l) => {
              const hiddenRec = analysis.hidden.find(
                (h) => h.className === schedule.name && h.code === l.code,
              );
              const sampleCell = analysis.cells[schedule.name]
                ?.flatMap((d) => d.flat())
                .find((c) => c.code === l.code);
              return (
                <div key={`${l.no}-${l.code}`} className="flex items-start justify-between gap-2 px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[14px] font-semibold text-label">{l.code}</span>
                      {hiddenRec ? (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-white"
                          style={{ background: 'var(--orange)' }}
                        >
                          Gizli {SCI_LABEL[hiddenRec.branch]}
                        </span>
                      ) : sampleCell ? (
                        <span className="rounded bg-fill px-1.5 py-0.5 text-[10px] font-medium text-label2">
                          {categoryShort(sampleCell.category)}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[12px] text-label2">{l.name}</div>
                    <div className="text-[12px] text-label">{l.teachers.join(', ')}</div>
                  </div>
                  <span className="tnum shrink-0 text-[13px] font-semibold text-label2">
                    {l.hours} sa
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
