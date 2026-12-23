import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { ActivityTab } from './components/ActivityTab';
import { DetailSheet } from './components/DetailSheet';
import { PlanTab } from './components/PlanTab';
import { ProgramsTab } from './components/ProgramsTab';
import { ResultsTab } from './components/ResultsTab';
import { SchedulePreviewSheet } from './components/SchedulePreviewSheet';
import { Sidebar, type AppTheme } from './components/Sidebar';
import { TabBar, type TabId } from './components/TabBar';
import { syncParticipantsFromMembers } from './lib/activity';
import { analyze } from './lib/analysis';
import { createProfile } from './lib/constants';
import { optimize } from './lib/optimizer';
import { loadState, saveState, sortClasses, type AppStateData } from './lib/storage';
import type { Candidate, ClassSchedule, ClubMember, ClubProfile, Sci } from './lib/types';

const THEME_KEY = 'aaal_theme_v1';

const TAB_TITLE: Record<TabId, string> = {
  plan: 'Planla',
  results: 'Sonuçlar',
  activity: 'Faaliyet',
  programs: 'Programlar',
};

function readInitialTheme(): AppTheme {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // localStorage erişilemiyorsa sistem tercihini kullan
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
    return 'light';
  }
  return 'dark';
}

function useIsTablet(): boolean {
  const [isTablet, setIsTablet] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(min-width: 768px)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsTablet(e.matches);
    setIsTablet(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return isTablet;
}

export default function App() {
  const [state, setState] = useState<AppStateData>(() => loadState());
  const [tab, setTab] = useState<TabId>(() => (loadState().classes.length === 0 ? 'programs' : 'plan'));
  const [theme, setTheme] = useState<AppTheme>(() => readInitialTheme());
  const [scrolled, setScrolled] = useState(false);

  // Telefon (< 768px) Bottom Sheet seçimleri
  const [selectedCandidateKey, setSelectedCandidateKey] = useState<string | null>(null);
  const [previewClassName, setPreviewClassName] = useState<string | null>(null);

  // Tablet (>= 768px) canlı sağ panel seçimleri
  const [inspectedCandidateKey, setInspectedCandidateKey] = useState<string | null>(null);
  const [inspectedClassName, setInspectedClassName] = useState<string | null>(null);

  const [storageWarn, setStorageWarn] = useState(false);
  const isTablet = useIsTablet();

  // Tema senkronizasyonu (DOM + Android sistem çubukları)
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // yoksay
    }
    window.AAALBridge?.setSystemBarTheme?.(theme === 'dark');
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Telefon Large Title -> kompakt başlık geçişi
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 34);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Android geri tuşu için basit geçmiş yönetimi
  const overlayRef = useRef({ detail: false, preview: false, tab });
  overlayRef.current = {
    detail: selectedCandidateKey !== null,
    preview: previewClassName !== null,
    tab,
  };

  useEffect(() => {
    const onPop = () => {
      if (overlayRef.current.detail) {
        setSelectedCandidateKey(null);
      } else if (overlayRef.current.preview) {
        setPreviewClassName(null);
      } else if (overlayRef.current.tab !== 'plan') {
        setTab('plan');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const pushHistory = useCallback(() => {
    try {
      window.history.pushState({ aaal: true }, '');
    } catch {
      // yoksay
    }
  }, []);

  const openTab = useCallback(
    (next: TabId) => {
      if (next === tab) return;
      if (next !== 'plan') pushHistory();
      setTab(next);
      window.scrollTo({ top: 0 });
    },
    [tab, pushHistory],
  );

  const openCandidate = useCallback(
    (c: Candidate) => {
      setInspectedCandidateKey(c.key);
      if (!isTablet) {
        pushHistory();
        setSelectedCandidateKey(c.key);
      }
    },
    [isTablet, pushHistory],
  );

  const openPreview = useCallback(
    (cls: ClassSchedule) => {
      setInspectedClassName(cls.name);
      if (!isTablet) {
        pushHistory();
        setPreviewClassName(cls.name);
      }
    },
    [isTablet, pushHistory],
  );

  // Kalıcı localStorage kaydı
  useEffect(() => {
    const ok = saveState(state);
    setStorageWarn(!ok);
  }, [state]);

  const activeProfile = useMemo(
    () =>
      state.profiles.find((p) => p.id === state.activeProfileId) ?? state.profiles[0],
    [state.profiles, state.activeProfileId],
  );

  const analysis = useMemo(
    () => analyze(state.classes, state.overrides),
    [state.classes, state.overrides],
  );

  const result = useMemo(
    () => optimize(state.classes, analysis, activeProfile),
    [state.classes, analysis, activeProfile],
  );

  const selectedCandidate = useMemo(
    () =>
      selectedCandidateKey
        ? result.candidates.find((c) => c.key === selectedCandidateKey) ?? null
        : null,
    [selectedCandidateKey, result.candidates],
  );

  const previewClass = useMemo(
    () =>
      previewClassName
        ? state.classes.find((c) => c.name === previewClassName) ?? null
        : null,
    [previewClassName, state.classes],
  );

  const updateProfile = (patch: Partial<ClubProfile>) => {
    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) =>
        p.id === prev.activeProfileId ? { ...p, ...patch } : p,
      ),
    }));
  };

  const handleSetMembers = (members: ClubMember[]) => {
    setState((prev) => {
      const known = prev.classes.map((c) => c.name);
      return {
        ...prev,
        profiles: prev.profiles.map((p) => {
          if (p.id !== prev.activeProfileId) return p;
          const nextParticipants = p.autoSyncRoster
            ? syncParticipantsFromMembers(p.participants, members, known)
            : p.participants;
          return { ...p, members, participants: nextParticipants };
        }),
      };
    });
  };

  const handleSyncRoster = () => {
    setState((prev) => {
      const known = prev.classes.map((c) => c.name);
      return {
        ...prev,
        profiles: prev.profiles.map((p) => {
          if (p.id !== prev.activeProfileId) return p;
          return {
            ...p,
            participants: syncParticipantsFromMembers(p.participants, p.members, known),
          };
        }),
      };
    });
  };

  const handleUseForActivity = (c: Candidate) => {
    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) =>
        p.id === prev.activeProfileId ? { ...p, selectedPlanKey: c.key } : p,
      ),
    }));
    setSelectedCandidateKey(null);
    openTab('activity');
  };

  const handleCreateProfile = (name: string) => {
    const prof = createProfile(name);
    const school = state.classes.find((c) => c.schoolName)?.schoolName ?? '';
    if (school) prof.reportMeta.schoolName = school;
    setState((prev) => ({
      ...prev,
      profiles: [...prev.profiles, prof],
      activeProfileId: prof.id,
    }));
  };

  const handleRenameProfile = (id: string, name: string) => {
    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.id === id ? { ...p, name } : p)),
    }));
  };

  const handleDeleteProfile = (id: string) => {
    setState((prev) => {
      if (prev.profiles.length <= 1) return prev;
      const profiles = prev.profiles.filter((p) => p.id !== id);
      const activeProfileId =
        prev.activeProfileId === id ? profiles[0].id : prev.activeProfileId;
      return { ...prev, profiles, activeProfileId };
    });
  };

  const handleAddClasses = (parsed: ClassSchedule[]) => {
    setState((prev) => {
      const byName = new Map(prev.classes.map((c) => [c.name, c]));
      for (const c of parsed) byName.set(c.name, c);
      const sorted = sortClasses([...byName.values()]);
      const school = sorted.find((c) => c.schoolName)?.schoolName ?? '';
      return {
        ...prev,
        classes: sorted,
        profiles: school
          ? prev.profiles.map((p) =>
              p.reportMeta.schoolName
                ? p
                : { ...p, reportMeta: { ...p.reportMeta, schoolName: school } },
            )
          : prev.profiles,
      };
    });
  };

  const handleRemoveFile = (fileName: string) => {
    setState((prev) => {
      const remaining = prev.classes.filter((c) => c.sourceFile !== fileName);
      const validNames = new Set(remaining.map((c) => c.name));
      return {
        ...prev,
        classes: remaining,
        profiles: prev.profiles.map((p) => ({
          ...p,
          participants: p.participants.filter((part) => validNames.has(part.className)),
        })),
      };
    });
  };

  const handleClearAll = () => {
    setInspectedClassName(null);
    setPreviewClassName(null);
    setState((prev) => ({
      ...prev,
      classes: [],
      overrides: {},
      profiles: prev.profiles.map((p) => ({ ...p, participants: [] })),
    }));
  };

  const handleSetOverride = (abbr: string, value: Sci | 'NONE' | null) => {
    setState((prev) => {
      const next = { ...prev.overrides };
      if (value === null) delete next[abbr];
      else next[abbr] = value;
      return { ...prev, overrides: next };
    });
  };

  return (
    <div className="min-h-screen bg-bg text-label md:flex">
      {/* iPadOS Sol Sidebar (>= 768px) */}
      <Sidebar
        active={tab}
        onChange={openTab}
        profiles={state.profiles}
        activeProfile={activeProfile}
        onSelectProfile={(id) => setState((prev) => ({ ...prev, activeProfileId: id }))}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <div className="min-w-0 flex-1">
        {/* Telefon (< 768px) Sticky Kompakt Başlık (kaydırılınca görünür) */}
        <header
          className={`nav-bar-blur sticky top-0 z-20 flex h-[52px] items-center justify-between px-4 transition-colors duration-150 md:hidden ${
            scrolled ? 'hairline-b' : 'bg-transparent backdrop-blur-none'
          }`}
          style={!scrolled ? { background: 'transparent', backdropFilter: 'none', WebkitBackdropFilter: 'none' } : undefined}
        >
          <div className="w-11 shrink-0" aria-hidden="true" />
          <h2
            className="truncate text-[17px] font-semibold tracking-[-0.02em] text-label transition-all duration-150"
            style={{
              opacity: scrolled ? 1 : 0,
              transform: scrolled ? 'translateY(0)' : 'translateY(6px)',
            }}
          >
            {TAB_TITLE[tab]}
          </h2>
          <button
            type="button"
            onClick={toggleTheme}
            className="press-scale -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-label2 hover:text-label"
            aria-label={theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
          >
            {theme === 'dark' ? (
              <Sun size={19} strokeWidth={1.75} />
            ) : (
              <Moon size={19} strokeWidth={1.75} />
            )}
          </button>
        </header>

        {/* Ana İçerik */}
        <main className="mx-auto w-full max-w-xl px-4 pb-[92px] md:max-w-[1440px] md:px-6 md:pb-10 md:pt-7 lg:px-8">
          {/* Telefon Large Title (30px, bold, -0.03em) */}
          <div
            className="mb-5 pt-0.5 transition-opacity duration-150 md:hidden"
            style={{ opacity: scrolled ? 0.2 : 1 }}
          >
            <h1 className="text-[30px] font-bold leading-tight tracking-[-0.03em] text-label">
              {TAB_TITLE[tab]}
            </h1>
          </div>

          {/* Tablet sade başlık */}
          <div className="mb-6 hidden items-baseline justify-between gap-4 md:flex">
            <h1 className="text-[28px] font-bold tracking-[-0.03em] text-label">
              {TAB_TITLE[tab]}
            </h1>
            <span className="text-[13px] font-medium text-label3">{activeProfile.name}</span>
          </div>

          {storageWarn && (
            <div
              className="mb-5 rounded-2xl px-4 py-3 text-[12.5px] font-medium text-orange"
              style={{ background: 'var(--orange-soft)', border: '1px solid rgba(255,159,10,0.22)' }}
            >
              Yerel depolama alanı dolu olabilir; son değişiklikler kalıcı kaydedilemedi.
            </div>
          )}

          {tab === 'plan' && (
            <PlanTab
              classes={state.classes}
              analysis={analysis}
              profiles={state.profiles}
              activeProfile={activeProfile}
              resultCount={result.candidates.length}
              lunch={result.lunch}
              onSelectProfile={(id) => setState((prev) => ({ ...prev, activeProfileId: id }))}
              onCreateProfile={handleCreateProfile}
              onRenameProfile={handleRenameProfile}
              onDeleteProfile={handleDeleteProfile}
              onUpdateProfile={updateProfile}
              onSyncRoster={handleSyncRoster}
              onGoPrograms={() => openTab('programs')}
              onGoResults={() => openTab('results')}
            />
          )}

          {tab === 'results' && (
            <ResultsTab
              profile={activeProfile}
              classes={state.classes}
              analysis={analysis}
              result={result}
              hasClasses={state.classes.length > 0}
              programDate={state.classes.find((c) => c.date)?.date ?? ''}
              activeCandidateKey={inspectedCandidateKey}
              onSelectCandidate={openCandidate}
              onInspectCandidate={(c) => setInspectedCandidateKey(c.key)}
              onUseForActivity={handleUseForActivity}
              onGoPlan={() => openTab('plan')}
              onGoPrograms={() => openTab('programs')}
            />
          )}

          {tab === 'activity' && (
            <ActivityTab
              classes={state.classes}
              analysis={analysis}
              profiles={state.profiles}
              activeProfile={activeProfile}
              result={result}
              onSelectProfile={(id) => setState((prev) => ({ ...prev, activeProfileId: id }))}
              onUpdateProfile={updateProfile}
              onSetMembers={handleSetMembers}
              onSyncRoster={handleSyncRoster}
              onGoResults={() => openTab('results')}
              onGoPrograms={() => openTab('programs')}
            />
          )}

          {tab === 'programs' && (
            <ProgramsTab
              classes={state.classes}
              analysis={analysis}
              overrides={state.overrides}
              selectedClassName={inspectedClassName}
              onAddClasses={handleAddClasses}
              onRemoveFile={handleRemoveFile}
              onClearAll={handleClearAll}
              onSetOverride={handleSetOverride}
              onPreviewClass={openPreview}
            />
          )}
        </main>
      </div>

      {/* Telefon Alt Sekme Çubuğu (< 768px) */}
      <TabBar active={tab} onChange={openTab} />

      {/* Telefon Öneri Detay Bottom Sheet */}
      <DetailSheet
        candidate={isTablet ? null : selectedCandidate}
        profile={activeProfile}
        classes={state.classes}
        analysis={analysis}
        totalMembers={result.totalMembers}
        lunch={result.lunch}
        onUseForActivity={handleUseForActivity}
        onClose={() => setSelectedCandidateKey(null)}
      />

      {/* Telefon Haftalık Şube Programı Bottom Sheet */}
      <SchedulePreviewSheet
        schedule={isTablet ? null : previewClass}
        analysis={analysis}
        onClose={() => setPreviewClassName(null)}
      />
    </div>
  );
}
