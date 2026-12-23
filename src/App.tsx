import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityTab } from './components/ActivityTab';
import { DetailSheet } from './components/DetailSheet';
import { PlanTab } from './components/PlanTab';
import { ProgramsTab } from './components/ProgramsTab';
import { ResultsTab } from './components/ResultsTab';
import { SchedulePreviewSheet } from './components/SchedulePreviewSheet';
import { TabBar, type TabId } from './components/TabBar';
import { syncParticipantsFromMembers } from './lib/activity';
import { analyze } from './lib/analysis';
import { createProfile } from './lib/constants';
import { optimize } from './lib/optimizer';
import { loadState, saveState, sortClasses, type AppStateData } from './lib/storage';
import type { Candidate, ClassSchedule, ClubMember, ClubProfile, Sci } from './lib/types';

const TAB_TITLE: Record<TabId, string> = {
  plan: 'Planla',
  results: 'Sonuçlar',
  activity: 'Faaliyet',
  programs: 'Programlar',
};

export default function App() {
  const [state, setState] = useState<AppStateData>(() => loadState());
  const [tab, setTab] = useState<TabId>(() => (loadState().classes.length === 0 ? 'programs' : 'plan'));
  const [selectedCandidateKey, setSelectedCandidateKey] = useState<string | null>(null);
  const [previewClassName, setPreviewClassName] = useState<string | null>(null);
  const [storageWarn, setStorageWarn] = useState(false);

  // Android geri tuşu için basit geçmiş yönetimi
  const overlayRef = useRef({ detail: false, preview: false, tab: tab });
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
      pushHistory();
      setSelectedCandidateKey(c.key);
    },
    [pushHistory],
  );

  const openPreview = useCallback(
    (cls: ClassSchedule) => {
      pushHistory();
      setPreviewClassName(cls.name);
    },
    [pushHistory],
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
    <div className="min-h-screen bg-bg text-label">
      {/* Üst Başlık */}
      <header
        className="nav-bar-blur sticky top-0 z-20"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="mx-auto flex max-w-xl items-baseline justify-between gap-2 px-4 py-3">
          <h1 className="text-[22px] font-bold tracking-tight text-label">
            {TAB_TITLE[tab]}
          </h1>
          <span className="truncate text-[12px] font-medium text-label2">
            AAAL Toplantı Ayarlayıcı
          </span>
        </div>
      </header>

      {/* İçerik */}
      <main
        className="mx-auto max-w-xl px-4 pt-4"
        style={{ paddingBottom: 'calc(76px + env(safe-area-inset-bottom))' }}
      >
        {storageWarn && (
          <div
            className="inset-card hairline-all mb-4 px-4 py-2.5 text-[12px] font-medium"
            style={{ borderColor: 'var(--orange)', color: 'var(--orange)' }}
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
            result={result}
            hasClasses={state.classes.length > 0}
            programDate={state.classes.find((c) => c.date)?.date ?? ''}
            onSelectCandidate={openCandidate}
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
            onAddClasses={handleAddClasses}
            onRemoveFile={handleRemoveFile}
            onClearAll={handleClearAll}
            onSetOverride={handleSetOverride}
            onPreviewClass={openPreview}
          />
        )}
      </main>

      {/* Alt Sekme Çubuğu */}
      <TabBar
        active={tab}
        onChange={openTab}
        resultCount={result.candidates.length}
        memberCount={activeProfile.members.length}
        classCount={state.classes.length}
      />

      {/* Öneri Detay Paneli */}
      <DetailSheet
        candidate={selectedCandidate}
        profile={activeProfile}
        classes={state.classes}
        analysis={analysis}
        totalMembers={result.totalMembers}
        lunch={result.lunch}
        onUseForActivity={handleUseForActivity}
        onClose={() => setSelectedCandidateKey(null)}
      />

      {/* Haftalık Şube Programı Önizleme */}
      <SchedulePreviewSheet
        schedule={previewClass}
        analysis={analysis}
        onClose={() => setPreviewClassName(null)}
      />
    </div>
  );
}
