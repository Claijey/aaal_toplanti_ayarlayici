import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardList, Download } from 'lucide-react';
import { MODE_LABEL } from '../lib/constants';
import { cellLabel, isProtected, periodRange, timeRange } from '../lib/optimizer';
import {
  buildMatrixData,
  buildPosterFileName,
  renderCandidatePoster,
  type PosterTheme,
} from '../lib/summaryImage';
import type {
  Analysis,
  Candidate,
  CellInfo,
  ClassSchedule,
  ClubProfile,
  ProtectKey,
} from '../lib/types';
import { ExportPreviewModal } from './ExportPreviewModal';
import { ScreenTimeChart } from './ScreenTimeChart';

interface CandidateDetailViewProps {
  candidate: Candidate;
  profile: ClubProfile;
  classes: ClassSchedule[];
  analysis: Analysis;
  totalMembers: number;
  lunch: { start: string; end: string; afterPeriod: number } | null;
  onUseForActivity?: (c: Candidate) => void;
  /** Bottom sheet footer içine taşınmışsa false yapılır */
  showActions?: boolean;
  /** Dışarıdan ExportPreviewModal kontrolü (Bottom Sheet footer butonu için) */
  externalPreviewOpen?: boolean;
  onExternalPreviewClose?: () => void;
}

export function CandidateDetailView({
  candidate,
  profile,
  classes,
  analysis,
  totalMembers,
  lunch,
  onUseForActivity,
  showActions = true,
  externalPreviewOpen,
  onExternalPreviewClose,
}: CandidateDetailViewProps) {
  const [internalPreviewOpen, setInternalPreviewOpen] = useState(false);

  const previewOpen = externalPreviewOpen ?? internalPreviewOpen;
  const closePreview = () => {
    setInternalPreviewOpen(false);
    onExternalPreviewClose?.();
  };

  useEffect(() => {
    setInternalPreviewOpen(false);
  }, [candidate.key]);

  const matrix = useMemo(
    () => buildMatrixData(candidate, profile, classes, analysis, lunch),
    [candidate, profile, classes, analysis, lunch],
  );

  const periodRows = useMemo(() => {
    const byName = new Map(classes.map((c) => [c.name, c]));
    const parts = profile.participants
      .filter((p) => byName.has(p.className) && p.members > 0)
      .map((p) => ({ cls: byName.get(p.className)!, members: p.members }));
    if (!parts.length) return [];

    const periodsRef = parts[0].cls.periods;
    let maxP = Math.max(8, ...candidate.periods);
    for (const p of parts) {
      p.cls.grid.forEach((day) =>
        day.forEach((cell, idx) => {
          if (cell.length) maxP = Math.max(maxP, p.cls.periods[idx]?.index ?? idx + 1);
        }),
      );
    }
    maxP = Math.min(maxP, periodsRef.length);
    const protect = new Set<ProtectKey>(profile.protect);
    const selectedSet = new Set(candidate.periods);

    return Array.from({ length: maxP }, (_, i) => {
      const pIdx = i + 1;
      const period = periodsRef.find((x) => x.index === pIdx) ?? { index: pIdx, start: '', end: '' };
      const attending: { className: string; members: number; code: string; easy: boolean }[] = [];
      const blocked: { className: string; members: number; code: string; label: string; hidden: boolean }[] = [];
      let attendees = 0;

      for (const p of parts) {
        const col = p.cls.periods.findIndex((x) => x.index === pIdx);
        const cell: CellInfo[] = (col >= 0 && analysis.cells[p.cls.name]?.[candidate.day]?.[col]) || [];
        const code = cell.map((e) => e.code).join('/');
        if (cell.length && isProtected(cell, protect)) {
          blocked.push({
            className: p.cls.name,
            members: p.members,
            code,
            label: cell.map(cellLabel).join('/'),
            hidden: cell.some((e) => e.isHiddenBranch),
          });
        } else {
          const easy = !cell.length || cell.every((e) => e.category === 'BGMR');
          attending.push({
            className: p.cls.name,
            members: p.members,
            code: code || 'Boş',
            easy,
          });
          attendees += p.members;
        }
      }

      return { period, selected: selectedSet.has(pIdx), attendees, attending, blocked };
    });
  }, [candidate, classes, profile, analysis]);

  const chartData = useMemo(
    () =>
      periodRows.map((r) => ({
        index: r.period.index,
        attendees: r.attendees,
        selected: r.selected,
      })),
    [periodRows],
  );

  const renderCanvas = useCallback(
    (theme: PosterTheme) =>
      renderCandidatePoster(candidate, profile, classes, analysis, totalMembers, lunch, theme),
    [candidate, profile, classes, analysis, totalMembers, lunch],
  );

  const fileName = useMemo(
    () => buildPosterFileName(profile.name || 'aaal_toplanti', candidate.dayName, timeRange(candidate)),
    [candidate, profile.name],
  );

  return (
    <>
      <div className="space-y-5">
        {/* Hero başlık ve sade tipografik skor (turuncu hap yok) */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-[22px] font-bold tracking-[-0.025em] text-label">
              {candidate.dayName}{' '}
              <span className="tnum font-semibold text-accent">{timeRange(candidate)}</span>
            </h3>
            <p className="tnum mt-0.5 text-[13px] text-label2">
              {periodRange(candidate)} · {candidate.modes.map((m) => MODE_LABEL[m]).join(' / ')}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <div className="tnum flex items-baseline justify-end gap-1 leading-none">
              <span className="text-[28px] font-bold tracking-[-0.03em] text-label">
                {candidate.score.toFixed(1).replace('.', ',')}
              </span>
              <span className="text-[13px] font-medium text-label3">/ 100</span>
            </div>
            <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-label3">
              Uygunluk
            </div>
          </div>
        </div>

        {/* 4 KPI şeridi */}
        <div className="surface-card grid grid-cols-4 divide-x divide-[var(--sep)]">
          <div className="px-2 py-3 text-center">
            <div className="text-[11px] font-medium text-label2">Hacim</div>
            <div className="tnum mt-0.5 text-[16px] font-semibold text-label">{candidate.volume}</div>
          </div>
          <div className="px-2 py-3 text-center">
            <div className="text-[11px] font-medium text-label2">Ortalama</div>
            <div className="tnum mt-0.5 text-[16px] font-semibold text-label">
              {candidate.average.toFixed(1).replace('.', ',')}
            </div>
          </div>
          <div className="px-2 py-3 text-center">
            <div className="text-[11px] font-medium text-label2">Kapsam</div>
            <div className="tnum mt-0.5 text-[16px] font-semibold text-label">
              {candidate.coveredClasses}/{candidate.totalClasses}
            </div>
          </div>
          <div className="px-2 py-3 text-center">
            <div className="text-[11px] font-medium text-label2">Kolay İzin</div>
            <div className="tnum mt-0.5 text-[16px] font-semibold text-label">
              %{Math.round(candidate.easeRatio * 100)}
            </div>
          </div>
        </div>

        {/* Inline aksiyonlar (Tablet sağ panelde görünür) */}
        {showActions && (
          <div className="grid grid-cols-2 gap-2.5">
            {onUseForActivity && (
              <button
                type="button"
                onClick={() => onUseForActivity(candidate)}
                className="press-scale flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-fill px-3 text-[13px] font-semibold text-label"
                style={{ border: '1px solid var(--sep)' }}
              >
                <ClipboardList size={16} strokeWidth={1.75} />
                <span>Faaliyet Raporunda Kullan</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setInternalPreviewOpen(true)}
              className={`press-scale flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-accent px-3 text-[13px] font-semibold text-white ${
                onUseForActivity ? '' : 'col-span-2'
              }`}
            >
              <Download size={16} strokeWidth={1.75} />
              <span>Özet Görseli İndir</span>
            </button>
          </div>
        )}

        {/* Ekran Süresi tarzı saatlik katılım grafiği */}
        <section>
          <div className="mb-2 flex items-baseline justify-between px-1">
            <h4 className="text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
              Derslere Göre Katılım
            </h4>
            <span className="tnum text-[11px] text-label3">
              Toplam {totalMembers} kişi
            </span>
          </div>
          <div className="surface-card px-4 pb-3.5 pt-4">
            <ScreenTimeChart
              data={chartData}
              totalMembers={totalMembers}
              lunchAfterPeriod={lunch?.afterPeriod ?? null}
            />
          </div>
        </section>

        {/* Canlı 2D Şube × Ders Saati Matrisi */}
        {matrix.rows.length > 0 && (
          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
              <h4 className="text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
                Katılım Matrisi
              </h4>
              <div className="flex items-center gap-3 text-[11px] text-label3">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ background: 'var(--green)' }}
                  />
                  Kolay izin
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="matrix-protected inline-block h-2.5 w-3 rounded-[3px]"
                    style={{ border: '1px solid var(--sep-strong)' }}
                  />
                  FKB/Mat
                </span>
              </div>
            </div>

            <div className="surface-card isolate overflow-x-auto">
              <table className="w-full min-w-[460px] border-collapse text-left">
                <thead>
                  <tr className="hairline-b">
                    <th className="sticky left-0 z-[2] bg-card px-2.5 py-2 text-[11px] font-semibold text-label2">
                      Şube
                    </th>
                    {matrix.periods.map((mp, idx) => (
                      <Fragment key={mp.period.index}>
                        <th
                          className={`tnum px-1.5 py-2 text-center text-[11px] font-semibold ${
                            mp.selected ? 'text-label' : 'text-label3'
                          }`}
                        >
                          <div>{mp.period.index}.</div>
                          <div className="text-[9px] font-normal text-label3">
                            {mp.period.start}
                          </div>
                        </th>
                        {matrix.lunchAfterPeriod === mp.period.index &&
                          idx < matrix.periods.length - 1 && (
                            <th
                              className="w-3 px-0 text-center"
                              style={{ borderLeft: '1px dashed var(--sep-strong)' }}
                              aria-label="Öğle arası"
                            />
                          )}
                      </Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrix.rows.map((row) => (
                    <tr key={row.className} className="hairline-b last:border-b-0">
                      <td className="sticky left-0 z-[2] whitespace-nowrap bg-card px-3 py-2">
                        <div className="tnum text-[12px] font-semibold text-label">
                          {row.className}
                        </div>
                        <div className="tnum text-[10px] text-label3">{row.members} kişi</div>
                      </td>
                      {row.cells.map((cell, idx) => {
                        const mp = matrix.periods[idx];
                        const showLunchGap =
                          matrix.lunchAfterPeriod === mp?.period.index &&
                          idx < row.cells.length - 1;
                        return (
                          <Fragment key={cell.periodIndex}>
                            <td className="px-1 py-1.5 text-center align-middle">
                              {cell.status === 'attending' ? (
                                <div className="relative flex min-h-[34px] flex-col items-center justify-center rounded-lg bg-fill px-1.5 py-1">
                                  {cell.easy && (
                                    <span
                                      className="absolute left-1 top-1 h-[4px] w-[4px] rounded-full"
                                      style={{ background: 'var(--green)' }}
                                    />
                                  )}
                                  <span className="max-w-[60px] truncate text-[10px] font-semibold text-label">
                                    {cell.code || 'Boş'}
                                  </span>
                                </div>
                              ) : cell.status === 'protected' ? (
                                <div
                                  className="matrix-protected flex min-h-[34px] flex-col items-center justify-center rounded-lg px-1.5 py-1 opacity-70"
                                  style={{ border: '1px solid var(--sep)' }}
                                >
                                  <span className="max-w-[60px] truncate text-[10px] font-medium text-label2">
                                    {cell.code}
                                  </span>
                                  {cell.subLabel && (
                                    <span
                                      className="max-w-[64px] truncate text-[8.5px] font-medium"
                                      style={{ color: cell.hidden ? 'var(--orange)' : 'var(--label3)' }}
                                    >
                                      {cell.subLabel}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="flex min-h-[34px] items-center justify-center text-[11px] text-label3/50">
                                  —
                                </div>
                              )}
                            </td>
                            {showLunchGap && (
                              <td
                                className="w-3 px-0"
                                style={{ borderLeft: '1px dashed var(--sep-strong)' }}
                              />
                            )}
                          </Fragment>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="hairline-t">
                    <td className="sticky left-0 z-[2] bg-card px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-label3">
                      Katılım
                    </td>
                    {matrix.periods.map((mp, idx) => (
                      <Fragment key={mp.period.index}>
                        <td
                          className={`tnum px-1.5 py-2 text-center text-[11px] font-semibold ${
                            !mp.selected
                              ? 'text-label3'
                              : mp.attendees === totalMembers
                                ? 'text-green'
                                : 'text-label'
                          }`}
                        >
                          {mp.attendees}/{totalMembers}
                        </td>
                        {matrix.lunchAfterPeriod === mp.period.index &&
                          idx < matrix.periods.length - 1 && (
                            <td
                              className="w-3 px-0"
                              style={{ borderLeft: '1px dashed var(--sep-strong)' }}
                            />
                          )}
                      </Fragment>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        )}

        {/* Ders ders sade metin dökümü */}
        <section>
          <h4 className="mb-2 px-1 text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
            Ders Ders Özet
          </h4>
          <div className="surface-card group-divider">
            {periodRows.map((row) => (
              <div
                key={row.period.index}
                className={`px-4 py-3 ${row.selected ? '' : 'opacity-55'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="tnum text-[14px] font-semibold text-label">
                      {row.period.index}. Ders
                    </span>
                    <span className="tnum text-[12px] text-label3">
                      {row.period.start}–{row.period.end}
                    </span>
                    {row.selected && (
                      <span
                        className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-accent"
                        style={{ background: 'var(--accent-soft)' }}
                      >
                        Seçili
                      </span>
                    )}
                  </div>
                  <span
                    className={`tnum text-[13px] font-semibold ${
                      row.attendees === totalMembers
                        ? 'text-green'
                        : row.attendees > 0
                          ? 'text-label'
                          : 'text-red'
                    }`}
                  >
                    {row.attendees}/{totalMembers}
                  </span>
                </div>

                {row.attending.length > 0 && (
                  <p className="tnum mt-1.5 text-[12px] leading-relaxed text-label2">
                    <span className="font-medium text-label">Katılan: </span>
                    {row.attending
                      .map((a) => `${a.className} (${a.code})`)
                      .join(', ')}
                  </p>
                )}

                {row.blocked.length > 0 && (
                  <p className="tnum mt-1 text-[12px] leading-relaxed text-label3">
                    <span className="font-medium text-orange">Korunan: </span>
                    {row.blocked
                      .map((b) => `${b.className} (${b.code} · ${b.label})`)
                      .join(', ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      <ExportPreviewModal
        open={previewOpen}
        onClose={closePreview}
        title={`${candidate.dayName} · Paylaşım Kartı`}
        fileName={fileName}
        renderCanvas={renderCanvas}
      />
    </>
  );
}
