import { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  ChevronRight,
  Clock,
  Download,
} from 'lucide-react';
import { CRITERION_LABEL, DAY_SHORT, MODE_LABEL } from '../lib/constants';
import { periodRange, timeRange } from '../lib/optimizer';
import {
  buildPosterFileName,
  renderLunchPoster,
  type PosterTheme,
} from '../lib/summaryImage';
import type { Candidate, ClubProfile, OptimizeResult } from '../lib/types';
import { ExportPreviewModal } from './ExportPreviewModal';

interface ResultsTabProps {
  profile: ClubProfile;
  result: OptimizeResult;
  hasClasses: boolean;
  programDate?: string;
  onSelectCandidate: (c: Candidate) => void;
  onGoPlan: () => void;
  onGoPrograms: () => void;
}

export function scoreColor(score: number): string {
  if (score >= 80) return 'var(--green)';
  if (score >= 55) return 'var(--orange)';
  return 'var(--red)';
}

export function ResultsTab({
  profile,
  result,
  hasClasses,
  programDate = '',
  onSelectCandidate,
  onGoPlan,
  onGoPrograms,
}: ResultsTabProps) {
  const [dayFilter, setDayFilter] = useState<number | 'ALL'>('ALL');
  const [lunchPreviewOpen, setLunchPreviewOpen] = useState(false);

  const availableDays = useMemo(() => {
    const s = new Set(result.candidates.map((c) => c.day));
    return [...s].sort((a, b) => a - b);
  }, [result.candidates]);

  const filtered = useMemo(
    () =>
      dayFilter === 'ALL'
        ? result.candidates
        : result.candidates.filter((c) => c.day === dayFilter),
    [result.candidates, dayFilter],
  );

  const showLunch = profile.modes.includes('ogle') && result.lunch && result.totalMembers > 0;

  const renderLunchCanvas = useCallback(
    (theme: PosterTheme) =>
      renderLunchPoster(profile, result.totalMembers, result.lunch!, theme, programDate),
    [profile, result.totalMembers, result.lunch, programDate],
  );

  const lunchFileName = useMemo(
    () =>
      result.lunch
        ? buildPosterFileName(
            profile.name || 'aaal_toplanti',
            'ogle_arasi',
            `${result.lunch.start}-${result.lunch.end}`,
          )
        : 'aaal_ogle_arasi.png',
    [profile.name, result.lunch],
  );

  if (!hasClasses) {
    return (
      <div className="inset-card px-5 py-10 text-center">
        <CalendarRange size={34} strokeWidth={1.75} className="mx-auto text-label2" />
        <h2 className="mt-3 text-[17px] font-semibold text-label">Program bulunamadı</h2>
        <p className="mt-1 text-[14px] text-label2">
          Öneri hesaplamak için önce ders programı PDF dosyalarını yükleyin.
        </p>
        <button
          type="button"
          onClick={onGoPrograms}
          className="mt-5 inline-flex items-center gap-1 rounded-xl bg-accent px-4 py-2.5 text-[15px] font-semibold text-white active:opacity-80"
        >
          PDF Yükle
        </button>
      </div>
    );
  }

  if (result.totalMembers === 0) {
    return (
      <div className="inset-card px-5 py-10 text-center">
        <CalendarRange size={34} strokeWidth={1.75} className="mx-auto text-label2" />
        <h2 className="mt-3 text-[17px] font-semibold text-label">Katılımcı seçilmedi</h2>
        <p className="mt-1 text-[14px] text-label2">
          Planla sekmesinden kulübe katılan şubeleri ve üye sayılarını belirleyin.
        </p>
        <button
          type="button"
          onClick={onGoPlan}
          className="mt-5 inline-flex items-center gap-1 rounded-xl bg-accent px-4 py-2.5 text-[15px] font-semibold text-white active:opacity-80"
        >
          Katılımcı Seç
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      {/* Özet şerit */}
      <div className="inset-card px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold text-label">{profile.name}</div>
            <div className="tnum mt-0.5 text-[13px] text-label2">
              {profile.participants.length} şube · {result.totalMembers} üye · {result.evaluated} aralık tarandı
            </div>
          </div>
          <span className="tnum shrink-0 rounded-full bg-fill px-2.5 py-1 text-[12px] font-semibold text-label">
            {result.candidates.length} öneri
          </span>
        </div>
      </div>

      {/* Öğle Arası sıfır kayıp bilgisi */}
      {showLunch && result.lunch && (
        <div className="inset-card px-4 py-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ background: 'var(--green)' }}
              >
                <Clock size={18} strokeWidth={1.75} />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-semibold text-label">Öğle Arası</span>
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
                    style={{ background: 'var(--green)' }}
                  >
                    Sıfır Kayıp
                  </span>
                </div>
                <div className="tnum mt-0.5 text-[14px] font-medium text-label">
                  {result.lunch.start}–{result.lunch.end} ({result.lunch.afterPeriod}. dersten sonra)
                </div>
                <div className="tnum mt-0.5 text-[12px] text-label2">
                  Tüm şubeler · {result.totalMembers}/{result.totalMembers} kişi · 0 ders kaybı
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLunchPreviewOpen(true)}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-fill px-2.5 text-[12px] font-medium text-label active:opacity-70"
            >
              <Download size={14} strokeWidth={1.75} />
              Görsel İndir
            </button>
          </div>
        </div>
      )}

      {/* Kısıt gevşetme uyarısı */}
      {result.relaxed && (
        <div
          className="hairline-all flex items-start gap-2.5 rounded-2xl bg-card px-4 py-3"
          style={{ borderColor: 'var(--orange)' }}
        >
          <AlertTriangle
            size={18}
            strokeWidth={1.75}
            className="mt-0.5 shrink-0"
            style={{ color: 'var(--orange)' }}
          />
          <p className="text-[13px] leading-snug text-label">
            Tüm kısıtları aynı anda sağlayan bir saat bulunamadı. En az ihlalli alternatifler aşağıda listelendi.
          </p>
        </div>
      )}

      {/* Gün filtresi */}
      {availableDays.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto px-0.5">
          <button
            type="button"
            onClick={() => setDayFilter('ALL')}
            className={`shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium ${
              dayFilter === 'ALL' ? 'bg-accent text-white' : 'bg-card text-label'
            }`}
          >
            Tümü
          </button>
          {availableDays.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDayFilter(d)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium ${
                dayFilter === d ? 'bg-accent text-white' : 'bg-card text-label'
              }`}
            >
              {DAY_SHORT[d]}
            </button>
          ))}
        </div>
      )}

      {/* Öneri kartları */}
      {filtered.length === 0 ? (
        <div className="inset-card px-4 py-8 text-center">
          <p className="text-[15px] font-medium text-label">Bu filtrede ders içi öneri yok</p>
          <p className="mt-1 text-[13px] text-label2">
            Zaman modlarını veya korunacak dersleri genişleterek yeniden deneyin.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((c, idx) => {
            const color = scoreColor(c.score);
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => onSelectCandidate(c)}
                className="inset-card block w-full px-4 py-3.5 text-left transition-opacity active:opacity-80"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="tnum text-[12px] font-semibold text-label2">#{idx + 1}</span>
                      <span className="text-[16px] font-semibold text-label">{c.dayName}</span>
                      <span className="tnum text-[15px] font-medium text-accent">
                        {timeRange(c)}
                      </span>
                    </div>
                    <div className="tnum mt-0.5 text-[13px] text-label2">
                      {periodRange(c)} · {c.modes.map((m) => MODE_LABEL[m]).join(' / ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className="tnum rounded-full px-2.5 py-1 text-[13px] font-semibold text-white"
                      style={{ background: color }}
                    >
                      {c.score.toFixed(1).replace('.', ',')}
                    </span>
                    <ChevronRight size={17} strokeWidth={1.75} className="text-label2" />
                  </div>
                </div>

                {/* Mini katılım çubuğu */}
                <div className="mt-3 flex items-end gap-1" aria-hidden="true">
                  {c.details.map((d) => {
                    const pct = result.totalMembers
                      ? Math.max(8, Math.round((d.attendees / result.totalMembers) * 100))
                      : 0;
                    return (
                      <div key={d.period.index} className="flex flex-1 flex-col items-center gap-1">
                        <div className="flex h-7 w-full items-end overflow-hidden rounded bg-fill">
                          <div
                            className="w-full rounded"
                            style={{
                              height: `${pct}%`,
                              background:
                                d.attendees === result.totalMembers
                                  ? 'var(--green)'
                                  : 'var(--accent)',
                            }}
                          />
                        </div>
                        <span className="tnum text-[10px] text-label2">{d.period.index}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Sayısal özet */}
                <div className="hairline-t mt-3 grid grid-cols-4 gap-2 pt-2.5 text-center">
                  <div>
                    <div className="text-[11px] text-label2">Hacim</div>
                    <div className="tnum text-[14px] font-semibold text-label">{c.volume}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-label2">Ortalama</div>
                    <div className="tnum text-[14px] font-semibold text-label">
                      {c.average.toFixed(1).replace('.', ',')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-label2">Kapsam</div>
                    <div className="tnum text-[14px] font-semibold text-label">
                      {c.coveredClasses}/{c.totalClasses}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-label2">İzin</div>
                    <div className="tnum text-[14px] font-semibold text-label">
                      %{Math.round(c.easeRatio * 100)}
                    </div>
                  </div>
                </div>

                {c.violations.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {c.violations.map((v) => (
                      <span
                        key={v}
                        className="rounded-md px-2 py-0.5 text-[11px] font-medium text-white"
                        style={{ background: 'var(--red)' }}
                      >
                        İhlal: {CRITERION_LABEL[v]}
                      </span>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
      {showLunch && result.lunch && (
        <ExportPreviewModal
          open={lunchPreviewOpen}
          onClose={() => setLunchPreviewOpen(false)}
          title="Öğle Arası · Paylaşım Kartı"
          fileName={lunchFileName}
          renderCanvas={renderLunchCanvas}
        />
      )}
    </div>
  );
}
