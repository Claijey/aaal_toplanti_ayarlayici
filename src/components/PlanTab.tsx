import { useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { PROTECT_OPTIONS } from '../lib/categories';
import {
  CRITERION_OPTIONS,
  DAY_SHORT,
  MODE_OPTIONS,
} from '../lib/constants';
import { DAY_NAMES } from '../lib/parser';
import type {
  Analysis,
  ClassSchedule,
  ClubProfile,
  CriterionKey,
  ModeKey,
  ProtectKey,
} from '../lib/types';
import { IosSwitch } from './IosSwitch';
import { Stepper } from './Stepper';

interface PlanTabProps {
  classes: ClassSchedule[];
  analysis: Analysis;
  profiles: ClubProfile[];
  activeProfile: ClubProfile;
  resultCount: number;
  lunch: { start: string; end: string; afterPeriod: number } | null;
  onSelectProfile: (id: string) => void;
  onCreateProfile: (name: string) => void;
  onRenameProfile: (id: string, name: string) => void;
  onDeleteProfile: (id: string) => void;
  onUpdateProfile: (patch: Partial<ClubProfile>) => void;
  onSyncRoster: () => void;
  onGoPrograms: () => void;
  onGoResults: () => void;
}

function toggleItem<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export function PlanTab({
  classes,
  analysis,
  profiles,
  activeProfile,
  resultCount,
  lunch,
  onSelectProfile,
  onCreateProfile,
  onRenameProfile,
  onDeleteProfile,
  onUpdateProfile,
  onSyncRoster,
  onGoPrograms,
  onGoResults,
}: PlanTabProps) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [addingProfile, setAddingProfile] = useState(false);
  const [newName, setNewName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [rosterSynced, setRosterSynced] = useState(false);

  const groupedClasses = useMemo(() => {
    const map = new Map<number, ClassSchedule[]>();
    for (const c of classes) {
      const g = c.grade || 0;
      const arr = map.get(g) ?? [];
      arr.push(c);
      map.set(g, arr);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [classes]);

  const maxDays = useMemo(() => {
    let m = 5;
    for (const c of classes) m = Math.max(m, c.days.length);
    return Math.min(7, m);
  }, [classes]);

  const partMap = useMemo(
    () => new Map(activeProfile.participants.map((p) => [p.className, p])),
    [activeProfile.participants],
  );

  const selectedParticipants = useMemo(() => {
    const order = new Map(classes.map((c, idx) => [c.name, idx]));
    return [...activeProfile.participants]
      .filter((p) => order.has(p.className))
      .sort((a, b) => (order.get(a.className) ?? 999) - (order.get(b.className) ?? 999));
  }, [activeProfile.participants, classes]);

  const totalMembers = useMemo(
    () => selectedParticipants.reduce((s, p) => s + (p.members > 0 ? p.members : 0), 0),
    [selectedParticipants],
  );

  const toggleClass = (className: string) => {
    if (partMap.has(className)) {
      onUpdateProfile({
        participants: activeProfile.participants.filter((p) => p.className !== className),
      });
    } else {
      onUpdateProfile({
        participants: [...activeProfile.participants, { className, members: 1, mandatory: false }],
      });
    }
  };

  const setMembers = (className: string, members: number) => {
    onUpdateProfile({
      participants: activeProfile.participants.map((p) =>
        p.className === className ? { ...p, members: Math.max(1, members) } : p,
      ),
    });
  };

  const toggleMandatory = (className: string) => {
    onUpdateProfile({
      participants: activeProfile.participants.map((p) =>
        p.className === className ? { ...p, mandatory: !p.mandatory } : p,
      ),
    });
  };

  const selectAllClasses = () => {
    const next = [...activeProfile.participants];
    const have = new Set(next.map((p) => p.className));
    for (const c of classes) {
      if (!have.has(c.name)) next.push({ className: c.name, members: 1, mandatory: false });
    }
    onUpdateProfile({ participants: next });
  };

  const clearAllClasses = () => {
    onUpdateProfile({ participants: [] });
  };

  const commitRename = () => {
    const clean = nameDraft.trim();
    if (clean) onRenameProfile(activeProfile.id, clean);
    setEditingName(false);
  };

  const commitAdd = () => {
    const clean = newName.trim();
    onCreateProfile(clean || `Kulüp ${profiles.length + 1}`);
    setNewName('');
    setAddingProfile(false);
  };

  const maxPeriodHint = useMemo(() => {
    let m = 8;
    for (const c of classes) m = Math.max(m, c.periods.length);
    return Math.min(10, Math.max(8, m));
  }, [classes]);

  const showSlidingBounds =
    activeProfile.modes.includes('kayan') || activeProfile.modes.includes('bolunmus');
  const lunchText = lunch ? `${lunch.start}–${lunch.end}` : '12:00–12:45';

  return (
    <div className="space-y-6 pb-8 md:grid md:grid-cols-[minmax(320px,0.92fr)_minmax(0,1.08fr)] md:items-start md:gap-6 md:space-y-0">
      {/* SOL PANEL: Kulüp Profili + Kompakt Şube Seçimi + Seçili Steppers */}
      <div className="space-y-6">
        {/* Kulüp Profili */}
        <section>
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
              Kulüp Profili
            </h2>
            <button
              type="button"
              onClick={() => {
                setAddingProfile((v) => !v);
                setEditingName(false);
                setConfirmDelete(false);
              }}
              className="press-scale inline-flex min-h-[32px] items-center gap-1 px-1 text-[13px] font-medium text-accent"
            >
              <Plus size={15} strokeWidth={1.75} />
              Yeni Profil
            </button>
          </div>

          <div className="surface-card group-divider">
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-3">
              {profiles.map((p) => {
                const active = p.id === activeProfile.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectProfile(p.id);
                      setEditingName(false);
                      setConfirmDelete(false);
                    }}
                    className={`press-scale min-h-[36px] shrink-0 rounded-full px-3.5 text-[13px] font-medium ${
                      active ? 'bg-accent text-white' : 'bg-fill text-label hover:bg-hover'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>

            {addingProfile && (
              <div className="flex items-center gap-2 px-4 py-3">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && commitAdd()}
                  placeholder="Örn. Robotik Kulübü"
                  autoFocus
                  className="min-h-[40px] min-w-0 flex-1 bg-transparent text-[15px] text-label placeholder:text-label3 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={commitAdd}
                  className="press-scale min-h-[36px] rounded-lg bg-accent px-3.5 text-[13px] font-semibold text-white"
                >
                  Ekle
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
              {editingName ? (
                <div className="flex flex-1 items-center gap-2">
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && commitRename()}
                    autoFocus
                    className="min-h-[40px] min-w-0 flex-1 bg-transparent text-[15px] text-label focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={commitRename}
                    className="press-scale min-h-[36px] rounded-lg bg-accent px-3.5 text-[13px] font-semibold text-white"
                  >
                    Kaydet
                  </button>
                </div>
              ) : (
                <>
                  <div className="min-w-0 flex-1 py-0.5">
                    <div className="truncate text-[15px] font-semibold text-label">
                      {activeProfile.name}
                    </div>
                    <div className="tnum text-[12px] text-label2">
                      {selectedParticipants.length} şube · {totalMembers} üye seçili
                    </div>
                  </div>
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setNameDraft(activeProfile.name);
                        setEditingName(true);
                        setAddingProfile(false);
                        setConfirmDelete(false);
                      }}
                      className="press-scale flex h-11 w-11 items-center justify-center rounded-full text-label3 hover:bg-hover hover:text-label"
                      aria-label="Profil adını düzenle"
                    >
                      <Pencil size={16} strokeWidth={1.75} />
                    </button>
                    {profiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirmDelete) {
                            onDeleteProfile(activeProfile.id);
                            setConfirmDelete(false);
                          } else {
                            setConfirmDelete(true);
                          }
                        }}
                        className={`press-scale flex h-11 items-center justify-center rounded-full px-2.5 text-[12px] font-semibold ${
                          confirmDelete
                            ? 'text-red'
                            : 'text-label3 hover:text-red active:text-red'
                        }`}
                        aria-label="Profili sil"
                      >
                        {confirmDelete ? 'Sil?' : <Trash2 size={16} strokeWidth={1.75} />}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Katılımcılar — Kompakt Kademe/Şube Grid */}
        <section>
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
              Katılımcı Şubeler
            </h2>
            {classes.length > 0 && (
              <div className="flex items-center gap-3 text-[13px] font-medium">
                <button
                  type="button"
                  onClick={selectAllClasses}
                  className="press-scale text-accent"
                >
                  Tümünü Seç
                </button>
                {selectedParticipants.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllClasses}
                    className="press-scale text-label2"
                  >
                    Temizle
                  </button>
                )}
              </div>
            )}
          </div>

          {classes.length === 0 ? (
            <div className="surface-card px-5 py-8 text-center">
              <p className="text-[15px] font-semibold text-label">Henüz ders programı yok</p>
              <p className="mt-1 text-[13px] text-label2">
                Şube seçebilmek için 9–12. sınıf MEB/Bilsa PDF dosyalarını yükleyin.
              </p>
              <button
                type="button"
                onClick={onGoPrograms}
                className="press-scale mt-4 inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-accent px-5 text-[14px] font-semibold text-white"
              >
                Programlar Sekmesine Git
                <ChevronRight size={16} strokeWidth={1.75} />
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Kadro Senkronizasyon şeridi */}
              {activeProfile.members.length > 0 && (
                <div className="surface-card flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="tnum text-[13px] font-medium text-label">
                      Kadroda {activeProfile.members.length} öğrenci var
                    </div>
                    <div className="text-[11px] text-label2">
                      {activeProfile.autoSyncRoster
                        ? 'Sayılar kadroyla otomatik eşitlenir'
                        : 'Şube sayılarını kadroya göre güncelle'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSyncRoster();
                      setRosterSynced(true);
                      setTimeout(() => setRosterSynced(false), 1800);
                    }}
                    className="press-scale inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-fill px-3 text-[12px] font-semibold text-accent"
                  >
                    {rosterSynced ? (
                      <Check size={14} strokeWidth={2} />
                    ) : (
                      <RefreshCw size={13} strokeWidth={1.75} />
                    )}
                    {rosterSynced ? 'Eşitlendi' : 'Eşitle'}
                  </button>
                </div>
              )}

              {/* Kademeye göre gruplanmış dokunulabilir kompakt grid */}
              <div className="surface-card space-y-4 p-4">
                {groupedClasses.map(([grade, list]) => (
                  <div key={grade}>
                    <div className="tnum mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-label3">
                        {grade ? `${grade}. Sınıf` : 'Diğer'}
                      </span>
                      <span className="text-[11px] text-label3">
                        {list.filter((c) => partMap.has(c.name)).length}/{list.length}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 md:grid-cols-4 lg:grid-cols-5">
                      {list.map((cls) => {
                        const selected = partMap.has(cls.name);
                        const part = partMap.get(cls.name);
                        return (
                          <button
                            key={cls.name}
                            type="button"
                            onClick={() => toggleClass(cls.name)}
                            className={`press-scale tnum flex min-h-[44px] flex-col items-center justify-center rounded-xl text-[14px] font-semibold ${
                              selected
                                ? 'bg-accent text-white'
                                : 'bg-fill text-label hover:bg-hover'
                            }`}
                          >
                            <span>{cls.name}</span>
                            {selected && part && (
                              <span className="text-[10px] font-medium leading-none opacity-85">
                                {part.members} kişi
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* YALNIZCA seçili şubelerin Stepper & Zorunlu satırları */}
              {selectedParticipants.length > 0 ? (
                <div>
                  <div className="mb-2 flex items-center justify-between px-1">
                    <h3 className="text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
                      Seçili Şubeler ({selectedParticipants.length})
                    </h3>
                    <span className="tnum text-[12px] text-label3">
                      Toplam {totalMembers} üye
                    </span>
                  </div>
                  <div className="surface-card group-divider">
                    {selectedParticipants.map((part) => (
                      <div
                        key={part.className}
                        className="flex items-center justify-between gap-2 px-4 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleClass(part.className)}
                            className="press-scale -ml-2 flex h-10 w-8 shrink-0 items-center justify-center rounded-lg text-label3 hover:text-red active:text-red"
                            aria-label={`${part.className} çıkar`}
                          >
                            <X size={15} strokeWidth={1.75} />
                          </button>
                          <div className="min-w-0">
                            <div className="tnum text-[15px] font-semibold text-label">
                              {part.className}
                            </div>
                            {part.mandatory && (
                              <div className="text-[11px] font-medium text-accent">
                                Zorunlu şube
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleMandatory(part.className)}
                            className={`press-scale inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 text-[12px] font-medium ${
                              part.mandatory
                                ? 'text-accent'
                                : 'bg-fill text-label2 hover:text-label'
                            }`}
                            style={
                              part.mandatory
                                ? { background: 'var(--accent-soft)' }
                                : undefined
                            }
                            aria-label={`${part.className} zorunlu şube`}
                          >
                            <ShieldCheck size={14} strokeWidth={1.75} />
                            <span className="hidden sm:inline">Zorunlu</span>
                          </button>
                          <Stepper
                            value={part.members}
                            min={1}
                            max={60}
                            onChange={(n) => setMembers(part.className, n)}
                            ariaLabel={`${part.className} üye sayısı`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="px-1 text-[12px] text-label3">
                  Yukarıdaki şubelere dokunarak toplantıya katılacak sınıfları ekleyin.
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* SAĞ PANEL: Günler, Korunacak Dersler, Zaman Modları, Kriterler, Sabit CTA */}
      <div className="space-y-6">
        {/* Günler */}
        <section>
          <h2 className="mb-2 px-1 text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
            Günler
          </h2>
          <div className="surface-card p-2">
            <div className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: maxDays }, (_, d) => {
                const active = activeProfile.days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      const next = toggleItem(activeProfile.days, d).sort((a, b) => a - b);
                      if (next.length > 0) onUpdateProfile({ days: next });
                    }}
                    title={DAY_NAMES[d]}
                    className={`press-scale min-h-[44px] rounded-xl text-[13px] font-semibold ${
                      active ? 'bg-accent text-white' : 'bg-fill text-label hover:bg-hover'
                    }`}
                  >
                    {DAY_SHORT[d]}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Korunacak Dersler */}
        <section>
          <h2 className="mb-2 px-1 text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
            Korunacak Dersler
          </h2>
          <div className="surface-card group-divider">
            {PROTECT_OPTIONS.map((opt) => {
              const on = activeProfile.protect.includes(opt.key);
              const note =
                opt.key === 'HIDDEN' && analysis.hidden.length > 0
                  ? `${opt.note} (${analysis.hidden.length} tespit)`
                  : opt.note;
              return (
                <div
                  key={opt.key}
                  className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-medium text-label">{opt.label}</div>
                    {note && <div className="tnum mt-0.5 text-[12px] text-label2">{note}</div>}
                  </div>
                  <IosSwitch
                    checked={on}
                    ariaLabel={opt.label}
                    onChange={() =>
                      onUpdateProfile({
                        protect: toggleItem<ProtectKey>(activeProfile.protect, opt.key),
                      })
                    }
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* Zaman Modları */}
        <section>
          <h2 className="mb-2 px-1 text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
            Zaman Modları
          </h2>
          <div className="surface-card group-divider">
            {MODE_OPTIONS.map((opt) => {
              const on = activeProfile.modes.includes(opt.key);
              const desc =
                opt.key === 'ogle' ? `${lunchText} sıfır kayıp bilgisi` : opt.desc;
              return (
                <div
                  key={opt.key}
                  className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-medium text-label">{opt.label}</div>
                    <div className="tnum mt-0.5 text-[12px] text-label2">{desc}</div>
                  </div>
                  <IosSwitch
                    checked={on}
                    ariaLabel={opt.label}
                    onChange={() => {
                      const next = toggleItem<ModeKey>(activeProfile.modes, opt.key);
                      if (next.length > 0) onUpdateProfile({ modes: next });
                    }}
                  />
                </div>
              );
            })}

            {showSlidingBounds && (
              <div className="space-y-3 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[13.5px] text-label">Minimum ders sayısı</span>
                  <Stepper
                    value={activeProfile.slidingMin}
                    min={1}
                    max={activeProfile.slidingMax}
                    onChange={(n) => onUpdateProfile({ slidingMin: n })}
                    ariaLabel="Minimum ders sayısı"
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[13.5px] text-label">Maksimum ders sayısı</span>
                  <Stepper
                    value={activeProfile.slidingMax}
                    min={activeProfile.slidingMin}
                    max={maxPeriodHint}
                    onChange={(n) => onUpdateProfile({ slidingMax: n })}
                    ariaLabel="Maksimum ders sayısı"
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Optimizasyon Kriterleri */}
        <section>
          <h2 className="mb-2 px-1 text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
            Optimizasyon Kriterleri
          </h2>
          <div className="surface-card group-divider">
            {CRITERION_OPTIONS.map((opt) => {
              const on = activeProfile.criteria.includes(opt.key);
              return (
                <div key={opt.key}>
                  <div className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-[14.5px] font-medium text-label">{opt.label}</div>
                      <div className="mt-0.5 text-[12px] text-label2">{opt.desc}</div>
                    </div>
                    <IosSwitch
                      checked={on}
                      ariaLabel={opt.label}
                      onChange={() =>
                        onUpdateProfile({
                          criteria: toggleItem<CriterionKey>(activeProfile.criteria, opt.key),
                        })
                      }
                    />
                  </div>

                  {opt.key === 'zorunlu' && on && (
                    <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-0.5">
                      <span className="text-[12.5px] text-label2">
                        Zorunlu şube en az kaç ders (N)
                      </span>
                      <Stepper
                        value={activeProfile.mandatoryMinN}
                        min={1}
                        max={maxPeriodHint}
                        onChange={(n) => onUpdateProfile({ mandatoryMinN: n })}
                        ariaLabel="Zorunlu şube minimum ders"
                      />
                    </div>
                  )}

                  {opt.key === 'olu_saat' && on && (
                    <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-0.5">
                      <span className="text-[12.5px] text-label2">
                        Minimum katılım alt sınırı (X kişi)
                      </span>
                      <Stepper
                        value={activeProfile.deadHourMin}
                        min={1}
                        max={Math.max(1, totalMembers || 30)}
                        onChange={(n) => onUpdateProfile({ deadHourMin: n })}
                        ariaLabel="Minimum katılım alt sınırı"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Sabit alt CTA */}
        <div className="md:sticky md:bottom-5 md:pt-1">
          <button
            type="button"
            onClick={onGoResults}
            disabled={classes.length === 0 || selectedParticipants.length === 0}
            className="press-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-[15px] font-semibold text-white disabled:opacity-40"
          >
            <span className="tnum">
              {resultCount > 0
                ? `Uygun Saatleri Gör (${resultCount} öneri)`
                : 'Uygun Saatleri Hesapla'}
            </span>
            <ChevronRight size={18} strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
}
