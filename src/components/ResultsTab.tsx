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
import type {
  Analysis,
  Candidate,
  ClassSchedule,
  ClubProfile,
  OptimizeResult,
} from '../lib/types';
import { CandidateDetailView } from './CandidateDetailView';
import { ExportPreviewModal } from './ExportPreviewModal';
import { ScreenTimeChart } from './ScreenTimeChart';

interface ResultsTabProps {
  profile: ClubProfile;
  classes: ClassSchedule[];
  analysis: Analysis;
  result: OptimizeResult;
  hasClasses: boolean;
  programDate?: string;
  activeCandidateKey?: string | null;
  onSelectCandidate: (c: Candidate) => void;
  onInspectCandidate?: (c: Candidate) => void;
  onUseForActivity?: (c: Candidate) => void;
  onGoPlan: () => void;
  onGoPrograms: () => void;
}

export function ResultsTab({
  profile,
  classes,
  analysis,
  result,
  hasClasses,
  programDate = '',
  activeCandidateKey,
  onSelectCandidate,
  onInspectCandidate,
  onUseForActivity,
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

  // Tablet sağ panelde anında gösterilecek aktif öneri
  const tabletActive = useMemo(() => {
    if (!filtered.length) return null;
    if (activeCandidateKey) {
      const hit = filtered.find((c) => c.key === activeCandidateKey);
      if (hit) return hit;
    }
    return filtered[0];
  }, [filtered, activeCandidateKey]);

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
      <div className="surface-card mx-auto max-w-md px-6 py-12 text-center">
        <CalendarRange size={34} strokeWidth={1.75} className="mx-auto text-label3" />
        <h2 className="mt-3 text-[17px] font-semibold text-label">Program bulunamadı</h2>
        <p className="mt-1 text-[14px] text-label2">
          Öneri hesaplamak için önce ders programı PDF dosyalarını yükleyin.
        </p>
        <button
          type="button"
          onClick={onGoPrograms}
          className="press-scale mt-5 inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-accent px-5 text-[14px] font-semibold text-white"
        >
          PDF Yükle
        </button>
      </div>
    );
  }

  if (result.totalMembers === 0) {
    return (
      <div className="surface-card mx-auto max-w-md px-6 py-12 text-center">
        <CalendarRange size={34} strokeWidth={1.75} className="mx-auto text-label3" />
        <h2 className="mt-3 text-[17px] font-semibold text-label">Katılımcı seçilmedi</h2>
        <p className="mt-1 text-[14px] text-label2">
          Planla sekmesinden kulübe katılan şubeleri ve üye sayılarını belirleyin.
        </p>
        <button
          type="button"
          onClick={onGoPlan}
          className="press-scale mt-5 inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-accent px-5 text-[14px] font-semibold text-white"
        >
          Katılımcı Seç
        </button>
      </div>
    );
  }

  return (
    <div className="pb-8 md:grid md:grid-cols-[330px_minmax(0,1fr)] md:items-start md:gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
      {/* SOL PANEL (Telefon'da tam genişlik liste) */}
      <div className="space-y-4">
        {/* Sade özet şerit */}
        <div className="flex items-baseline justify-between gap-2 px-1">
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold text-label">{profile.name}</div>
            <div className="tnum mt-0.5 text-[12px] text-label2">
              {profile.participants.length} şube · {result.totalMembers} üye · {result.evaluated} aralık
            </div>
          </div>
          <span className="tnum shrink-0 text-[12px] font-medium text-label3">
            {result.candidates.length} öneri
          </span>
        </div>

        {/* Öğle Arası sıfır kayıp bilgisi */}
        {showLunch && result.lunch && (
          <div className="surface-card flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-green"
                style={{ background: 'var(--green-soft)' }}
              >
                <Clock size={18} strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-semibold text-label">Öğle Arası</span>
                  <span className="text-[11px] font-semibold text-green">Sıfır kayıp</span>
                </div>
                <div className="tnum truncate text-[12px] text-label2">
                  {result.lunch.start}–{result.lunch.end} · {result.lunch.afterPeriod}. dersten sonra
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLunchPreviewOpen(true)}
              className="press-scale inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-fill px-2.5 text-[12px] font-medium text-label hover:bg-hover"
            >
              <Download size={14} strokeWidth={1.75} />
              <span className="hidden sm:inline">Kart</span>
            </button>
          </div>
        )}

        {/* Kısıt gevşetme uyarısı */}
        {result.relaxed && (
          <div
            className="flex items-start gap-2.5 rounded-2xl px-4 py-3"
            style={{ background: 'var(--orange-soft)', border: '1px solid rgba(255,159,10,0.22)' }}
          >
            <AlertTriangle size={17} strokeWidth={1.75} className="mt-0.5 shrink-0 text-orange" />
            <p className="text-[12.5px] leading-snug text-label">
              Tüm kısıtları aynı anda sağlayan bir saat bulunamadı. En az ihlalli alternatifler listelendi.
            </p>
          </div>
        )}

        {/* Gün filtresi */}
        {availableDays.length > 1 && (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setDayFilter('ALL')}
              className={`press-scale min-h-[36px] shrink-0 rounded-full px-3.5 text-[13px] font-medium ${
                dayFilter === 'ALL'
                  ? 'bg-accent text-white'
                  : 'bg-card text-label2 hover:bg-hover hover:text-label'
              }`}
              style={dayFilter === 'ALL' ? undefined : { border: '1px solid var(--sep)' }}
            >
              Tümü
            </button>
            {availableDays.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDayFilter(d)}
                className={`press-scale min-h-[36px] shrink-0 rounded-full px-3.5 text-[13px] font-medium ${
                  dayFilter === d
                    ? 'bg-accent text-white'
                    : 'bg-card text-label2 hover:bg-hover hover:text-label'
                }`}
                style={dayFilter === d ? undefined : { border: '1px solid var(--sep)' }}
              >
                {DAY_SHORT[d]}
              </button>
            ))}
          </div>
        )}

        {/* Öneri kartları */}
        {filtered.length === 0 ? (
          <div className="surface-card px-4 py-8 text-center">
            <p className="text-[15px] font-medium text-label">Bu filtrede ders içi öneri yok</p>
            <p className="mt-1 text-[13px] text-label2">
              Zaman modlarını veya korunacak dersleri genişleterek yeniden deneyin.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((c, idx) => {
              const isSelectedTablet = tabletActive?.key === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => {
                    onSelectCandidate(c);
                    onInspectCandidate?.(c);
                  }}
                  className={`press-scale surface-card block w-full px-4 py-3.5 text-left ${
                    isSelectedTablet
                      ? 'md:bg-hover md:!border-accent'
                      : 'hover:bg-hover/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="tnum text-[11px] font-semibold text-label3">
                          #{idx + 1}
                        </span>
                        <span className="text-[16px] font-semibold tracking-[-0.015em] text-label">
                          {c.dayName}
                        </span>
                        <span className="tnum text-[14px] font-medium text-accent">
                          {timeRange(c)}
                        </span>
                      </div>
                      <div className="tnum mt-0.5 text-[12px] text-label2">
                        {periodRange(c)} · {c.modes.map((m) => MODE_LABEL[m]).join(' / ')}
                      </div>
                    </div>

                    {/* Turuncu hap yerine sade tipografik skor */}
                    <div className="flex shrink-0 items-center gap-1.5">
                      <div className="tnum flex items-baseline gap-0.5">
                        <span className="text-[19px] font-bold tracking-[-0.025em] text-label">
                          {c.score.toFixed(1).replace('.', ',')}
                        </span>
                        <span className="text-[11px] font-medium text-label3">/100</span>
                      </div>
                      <ChevronRight
                        size={16}
                        strokeWidth={1.75}
                        className="text-label3 md:hidden"
                      />
                    </div>
                  </div>

                  {/* Apple Ekran Süresi tarzı zarif çubuk grafik */}
                  <div className="mt-3.5">
                    <ScreenTimeChart
                      compact
                      totalMembers={result.totalMembers}
                      lunchAfterPeriod={result.lunch?.afterPeriod ?? null}
                      data={c.details.map((d) => ({
                        index: d.period.index,
                        attendees: d.attendees,
                        selected: true,
                      }))}
                    />
                  </div>

                  {/* Sayısal özet */}
                  <div className="hairline-t mt-3 grid grid-cols-4 gap-2 pt-2.5 text-center">
                    <div>
                      <div className="text-[10.5px] text-label3">Hacim</div>
                      <div className="tnum text-[13px] font-semibold text-label">{c.volume}</div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-label3">Ortalama</div>
                      <div className="tnum text-[13px] font-semibold text-label">
                        {c.average.toFixed(1).replace('.', ',')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-label3">Kapsam</div>
                      <div className="tnum text-[13px] font-semibold text-label">
                        {c.coveredClasses}/{c.totalClasses}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-label3">İzin</div>
                      <div className="tnum text-[13px] font-semibold text-label">
                        %{Math.round(c.easeRatio * 100)}
                      </div>
                    </div>
                  </div>

                  {c.violations.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {c.violations.map((v) => (
                        <span
                          key={v}
                          className="rounded-md px-2 py-0.5 text-[11px] font-medium text-red"
                          style={{ background: 'var(--red-soft)' }}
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
      </div>

      {/* SAĞ PANEL: Yalnızca Tablet (>= 768px) — Canlı detay, matris ve çubuk grafiği */}
      <div className="hidden md:block md:sticky md:top-6">
        {tabletActive ? (
          <CandidateDetailView
            candidate={tabletActive}
            profile={profile}
            classes={classes}
            analysis={analysis}
            totalMembers={result.totalMembers}
            lunch={result.lunch}
            onUseForActivity={onUseForActivity}
          />
        ) : (
          <div className="surface-card px-6 py-16 text-center text-[14px] text-label2">
            Detayları görüntülemek için soldan bir öneri seçin.
          </div>
        )}
      </div>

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
