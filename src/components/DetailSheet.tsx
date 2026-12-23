import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardList, Download } from 'lucide-react';
import { MODE_LABEL } from '../lib/constants';
import { cellLabel, isProtected, periodRange, timeRange } from '../lib/optimizer';
import {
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
import { scoreColor } from './ResultsTab';
import { Sheet } from './Sheet';

interface DetailSheetProps {
  candidate: Candidate | null;
  profile: ClubProfile;
  classes: ClassSchedule[];
  analysis: Analysis;
  totalMembers: number;
  lunch: { start: string; end: string; afterPeriod: number } | null;
  onUseForActivity?: (c: Candidate) => void;
  onClose: () => void;
}

export function DetailSheet({
  candidate,
  profile,
  classes,
  analysis,
  totalMembers,
  lunch,
  onUseForActivity,
  onClose,
}: DetailSheetProps) {
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    setPreviewOpen(false);
  }, [candidate?.key]);

  // Ders ders (1–8 veya en son dolu ders) görünüm: seçili saatler vurgulu, dışındakiler de şeffaf biçimde görünür.
  const allPeriods = useMemo(() => {
    if (!candidate) return [];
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
      const attending: { className: string; members: number; code: string; label: string; easy: boolean }[] = [];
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
            label: cell.length ? cell.map(cellLabel).join('/') : 'Ders yok',
            easy,
          });
          attendees += p.members;
        }
      }

      return {
        period,
        selected: selectedSet.has(pIdx),
        attendees,
        attending,
        blocked,
      };
    });
  }, [candidate, classes, profile, analysis]);

  const renderCanvas = useCallback(
    (theme: PosterTheme) =>
      renderCandidatePoster(candidate!, profile, classes, analysis, totalMembers, lunch, theme),
    [candidate, profile, classes, analysis, totalMembers, lunch],
  );

  const fileName = useMemo(
    () =>
      candidate
        ? buildPosterFileName(profile.name || 'aaal_toplanti', candidate.dayName, timeRange(candidate))
        : 'aaal_ozet.png',
    [candidate, profile.name],
  );

  return (
    <>
      <Sheet
        open={Boolean(candidate)}
        onClose={onClose}
        title={candidate ? `${candidate.dayName} · ${timeRange(candidate)}` : ''}
        subtitle={
          candidate
            ? `${periodRange(candidate)} · ${candidate.modes.map((m) => MODE_LABEL[m]).join(', ')}`
            : undefined
        }
        headerRight={
          candidate && (
            <span
              className="tnum rounded-full px-2.5 py-1 text-[13px] font-semibold text-white"
              style={{ background: scoreColor(candidate.score) }}
            >
              {candidate.score.toFixed(1).replace('.', ',')}
            </span>
          )
        }
        footer={
          <div className="space-y-2">
            {onUseForActivity && candidate && (
              <button
                type="button"
                onClick={() => onUseForActivity(candidate)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-fill py-2.5 text-[14px] font-semibold text-label active:opacity-75"
              >
                <ClipboardList size={16} strokeWidth={1.75} />
                Faaliyet Raporunda Kullan
              </button>
            )}
            <button
              type="button"
              disabled={!candidate}
              onClick={() => setPreviewOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3 text-[15px] font-semibold text-white active:opacity-80 disabled:opacity-50"
            >
              <Download size={17} strokeWidth={1.75} />
              Özet Görseli İndir
            </button>
          </div>
        }
      >
        {candidate && (
          <div className="space-y-4">
            {/* Metrikler */}
            <div className="inset-card grid grid-cols-4 gap-2 px-3 py-3 text-center">
              <div>
                <div className="text-[11px] text-label2">Hacim</div>
                <div className="tnum text-[15px] font-semibold text-label">{candidate.volume}</div>
              </div>
              <div>
                <div className="text-[11px] text-label2">Ortalama</div>
                <div className="tnum text-[15px] font-semibold text-label">
                  {candidate.average.toFixed(1).replace('.', ',')}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-label2">Min Saat</div>
                <div className="tnum text-[15px] font-semibold text-label">{candidate.minAttendance}</div>
              </div>
              <div>
                <div className="text-[11px] text-label2">İzin</div>
                <div className="tnum text-[15px] font-semibold text-label">
                  %{Math.round(candidate.easeRatio * 100)}
                </div>
              </div>
            </div>

            {/* Ders ders (1–8) döküm */}
            <div className="space-y-2.5">
              <h3 className="px-1 text-[12px] font-medium uppercase tracking-wide text-label2">
                Ders Ders Katılım ve Korunan Şubeler
              </h3>
              {allPeriods.map((row) => {
                const ratioColor =
                  row.attendees === totalMembers
                    ? 'var(--green)'
                    : row.attendees > 0
                      ? 'var(--orange)'
                      : 'var(--red)';
                return (
                  <div key={row.period.index}>
                    <div
                      className={`inset-card px-3.5 py-3 ${row.selected ? '' : 'opacity-60'}`}
                      style={row.selected ? { border: '1px solid var(--accent)' } : undefined}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="tnum text-[14px] font-semibold text-label">
                            {row.period.index}. ders
                          </span>
                          <span className="tnum text-[13px] text-label2">
                            {row.period.start}–{row.period.end}
                          </span>
                          {row.selected ? (
                            <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              Seçili
                            </span>
                          ) : (
                            <span className="rounded bg-fill px-1.5 py-0.5 text-[10px] font-medium text-label2">
                              Dışı
                            </span>
                          )}
                        </div>
                        <span
                          className="tnum text-[13px] font-semibold"
                          style={{ color: ratioColor }}
                        >
                          {row.attendees}/{totalMembers} kişi
                        </span>
                      </div>

                      {row.attending.length > 0 && (
                        <div className="mt-2">
                          <div className="text-[11px] font-medium text-label2">Katılanlar</div>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {row.attending.map((a) => (
                              <span
                                key={a.className}
                                className="tnum rounded-lg bg-fill px-2 py-1 text-[12px] text-label"
                              >
                                <strong className="font-semibold">{a.className}</strong> ({a.members}k) ·{' '}
                                <span className="text-label2">{a.code}</span>
                                {a.easy && (
                                  <span
                                    className="ml-1 font-medium"
                                    style={{ color: 'var(--green)' }}
                                  >
                                    İzin kolay
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {row.blocked.length > 0 && (
                        <div className="mt-2">
                          <div className="text-[11px] font-medium text-label2">
                            Korunan / FKB Dersinde
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {row.blocked.map((b) => (
                              <span
                                key={b.className}
                                className="tnum hairline-all rounded-lg px-2 py-1 text-[12px] text-label"
                                style={{
                                  borderColor: b.hidden ? 'var(--orange)' : 'var(--red)',
                                }}
                              >
                                <strong className="font-semibold">{b.className}</strong> ({b.members}k) ·{' '}
                                {b.code}{' '}
                                <span
                                  className="font-medium"
                                  style={{ color: b.hidden ? 'var(--orange)' : 'var(--red)' }}
                                >
                                  ({b.label})
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {lunch && lunch.afterPeriod === row.period.index && (
                      <div className="mt-2.5 flex items-center justify-between rounded-xl bg-fill px-3.5 py-2 text-[12px]">
                        <span className="font-medium text-label">Öğle Arası (Sıfır Kayıp)</span>
                        <span className="tnum font-semibold" style={{ color: 'var(--green)' }}>
                          {lunch.start}–{lunch.end}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Sheet>

      {candidate && (
        <ExportPreviewModal
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title={`${candidate.dayName} · Paylaşım Kartı`}
          fileName={fileName}
          renderCanvas={renderCanvas}
        />
      )}
    </>
  );
}
