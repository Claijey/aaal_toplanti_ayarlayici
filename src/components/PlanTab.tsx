import { useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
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
  const [gradeFilter, setGradeFilter] = useState<number | 'ALL'>('ALL');
  const [rosterSynced, setRosterSynced] = useState(false);

  const grades = useMemo(() => {
    const s = new Set(classes.map((c) => c.grade));
    return [...s].sort((a, b) => a - b);
  }, [classes]);

  const maxDays = useMemo(() => {
    let m = 5;
    for (const c of classes) m = Math.max(m, c.days.length);
    return Math.min(7, m);
  }, [classes]);

  const visibleClasses = useMemo(
    () => (gradeFilter === 'ALL' ? classes : classes.filter((c) => c.grade === gradeFilter)),
    [classes, gradeFilter],
  );

  const partMap = useMemo(
    () => new Map(activeProfile.participants.map((p) => [p.className, p])),
    [activeProfile.participants],
  );

  const totalMembers = useMemo(
    () => activeProfile.participants.reduce((s, p) => s + (p.members > 0 ? p.members : 0), 0),
    [activeProfile.participants],
  );

  const toggleClass = (className: string) => {
    const exists = partMap.has(className);
    if (exists) {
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

  const selectVisibleAll = () => {
    const next = [...activeProfile.participants];
    const have = new Set(next.map((p) => p.className));
    for (const c of visibleClasses) {
      if (!have.has(c.name)) next.push({ className: c.name, members: 1, mandatory: false });
    }
    onUpdateProfile({ participants: next });
  };

  const clearVisible = () => {
    const drop = new Set(visibleClasses.map((c) => c.name));
    onUpdateProfile({
      participants: activeProfile.participants.filter((p) => !drop.has(p.className)),
    });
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
    <div className="space-y-5 pb-6">
      {/* Kulüp Profilleri */}
      <section>
        <div className="mb-1.5 flex items-center justify-between px-4">
          <h2 className="text-[12px] font-medium uppercase tracking-wide text-label2">
            Kulüp Profili
          </h2>
          <button
            type="button"
            onClick={() => {
              setAddingProfile((v) => !v);
              setEditingName(false);
              setConfirmDelete(false);
            }}
            className="inline-flex items-center gap-1 text-[13px] font-medium text-accent active:opacity-70"
          >
            <Plus size={15} strokeWidth={1.75} />
            Yeni Profil
          </button>
        </div>

        <div className="inset-card group-divider">
          <div className="flex gap-2 overflow-x-auto px-4 py-3">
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
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-[14px] font-medium transition-colors ${
                    active ? 'bg-accent text-white' : 'bg-fill text-label'
                  }`}
                >
                  {p.name}
                </button>
              );
            })}
          </div>

          {addingProfile && (
            <div className="flex items-center gap-2 px-4 py-2.5">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && commitAdd()}
                placeholder="Örn. Robotik Kulübü"
                autoFocus
                className="min-w-0 flex-1 rounded-lg bg-fill px-3 py-1.5 text-[15px] text-label placeholder:text-label2 focus:outline-none"
              />
              <button
                type="button"
                onClick={commitAdd}
                className="rounded-lg bg-accent px-3 py-1.5 text-[14px] font-semibold text-white active:opacity-80"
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
                  className="min-w-0 flex-1 rounded-lg bg-fill px-3 py-1 text-[15px] text-label focus:outline-none"
                />
                <button
                  type="button"
                  onClick={commitRename}
                  className="rounded-lg bg-accent px-3 py-1 text-[13px] font-semibold text-white"
                >
                  Kaydet
                </button>
              </div>
            ) : (
              <>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-medium text-label">
                    {activeProfile.name}
                  </div>
                  <div className="tnum text-[12px] text-label2">
                    {activeProfile.participants.length} şube, {totalMembers} üye seçili
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(activeProfile.name);
                      setEditingName(true);
                      setAddingProfile(false);
                      setConfirmDelete(false);
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-fill text-label2 active:opacity-70"
                    aria-label="Profil adını düzenle"
                  >
                    <Pencil size={15} strokeWidth={1.75} />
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
                      className={`flex h-8 items-center justify-center rounded-lg px-2 text-[12px] font-medium active:opacity-70 ${
                        confirmDelete ? 'bg-red text-white' : 'bg-fill text-red'
                      }`}
                      aria-label="Profili sil"
                    >
                      {confirmDelete ? 'Sil?' : <Trash2 size={15} strokeWidth={1.75} />}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Katılımcılar */}
      <section>
        <div className="mb-1.5 flex items-center justify-between px-4">
          <h2 className="text-[12px] font-medium uppercase tracking-wide text-label2">
            Katılımcılar
          </h2>
          {classes.length > 0 && (
            <div className="flex items-center gap-3 text-[13px] font-medium">
              <button type="button" onClick={selectVisibleAll} className="text-accent active:opacity-70">
                Tümünü Seç
              </button>
              <button type="button" onClick={clearVisible} className="text-label2 active:opacity-70">
                Temizle
              </button>
            </div>
          )}
        </div>

        {classes.length === 0 ? (
          <div className="inset-card px-4 py-6 text-center">
            <p className="text-[15px] font-medium text-label">Henüz ders programı yüklenmedi</p>
            <p className="mt-1 text-[13px] text-label2">
              Şube seçebilmek için 9–12. sınıf MEB/Bilsa PDF dosyalarını yükleyin.
            </p>
            <button
              type="button"
              onClick={onGoPrograms}
              className="mt-4 inline-flex items-center gap-1 rounded-xl bg-accent px-4 py-2 text-[14px] font-semibold text-white active:opacity-80"
            >
              Programlar Sekmesine Git
              <ChevronRight size={16} strokeWidth={1.75} />
            </button>
          </div>
        ) : (
          <div className="inset-card group-divider">
            {activeProfile.members.length > 0 && (
              <div className="flex items-center justify-between gap-2 px-4 py-2.5">
                <div className="min-w-0">
                  <div className="tnum text-[13px] font-medium text-label">
                    Kadroda {activeProfile.members.length} öğrenci kayıtlı
                  </div>
                  <div className="text-[11px] text-label2">
                    {activeProfile.autoSyncRoster
                      ? 'Otomatik senkronizasyon açık'
                      : 'Şube sayılarını üye listesinden güncelle'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSyncRoster();
                    setRosterSynced(true);
                    setTimeout(() => setRosterSynced(false), 1800);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-fill px-2.5 py-1.5 text-[12px] font-semibold text-accent active:opacity-70"
                >
                  {rosterSynced ? (
                    <Check size={14} strokeWidth={1.75} />
                  ) : (
                    <RefreshCw size={13} strokeWidth={1.75} />
                  )}
                  {rosterSynced ? 'Eşitlendi' : 'Kadroya Göre Senkronize Et'}
                </button>
              </div>
            )}
            {grades.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setGradeFilter('ALL')}
                  className={`tnum shrink-0 rounded-full px-3 py-1 text-[13px] font-medium ${
                    gradeFilter === 'ALL' ? 'bg-label text-bg' : 'bg-fill text-label'
                  }`}
                >
                  Tümü ({classes.length})
                </button>
                {grades.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGradeFilter(g)}
                    className={`tnum shrink-0 rounded-full px-3 py-1 text-[13px] font-medium ${
                      gradeFilter === g ? 'bg-label text-bg' : 'bg-fill text-label'
                    }`}
                  >
                    {g}. Sınıf
                  </button>
                ))}
              </div>
            )}

            {visibleClasses.map((cls) => {
              const part = partMap.get(cls.name);
              const selected = Boolean(part);
              return (
                <div
                  key={cls.name}
                  className="flex items-center justify-between gap-2 px-4 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleClass(cls.name)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span
                      className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full transition-colors ${
                        selected ? 'bg-accent text-white' : 'hairline-all bg-transparent'
                      }`}
                    >
                      {selected && <Check size={13} strokeWidth={2.5} />}
                    </span>
                    <div className="min-w-0">
                      <div className="tnum text-[15px] font-medium text-label">{cls.name}</div>
                      {part?.mandatory && (
                        <div className="text-[11px] font-medium text-accent">
                          Zorunlu şube (benim sınıfım)
                        </div>
                      )}
                    </div>
                  </button>

                  {part && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleMandatory(cls.name)}
                        className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium transition-colors ${
                          part.mandatory ? 'bg-accent text-white' : 'bg-fill text-label2'
                        }`}
                        title="Zorunlu şube (benim sınıfım)"
                      >
                        <ShieldCheck size={14} strokeWidth={1.75} />
                        Zorunlu
                      </button>
                      <Stepper
                        value={part.members}
                        min={1}
                        max={60}
                        onChange={(n) => setMembers(cls.name, n)}
                        ariaLabel={`${cls.name} üye sayısı`}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {classes.length > 0 && (
          <p className="mt-1.5 px-4 text-[12px] text-label2">
            Üye sayısını artırıp azaltabilir, kendi sınıfınızı Zorunlu olarak işaretleyebilirsiniz.
          </p>
        )}
      </section>

      {/* Günler */}
      <section>
        <h2 className="mb-1.5 px-4 text-[12px] font-medium uppercase tracking-wide text-label2">
          Günler
        </h2>
        <div className="inset-card px-4 py-3">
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
                  className={`rounded-xl py-2 text-[13px] font-semibold transition-colors ${
                    active ? 'bg-accent text-white' : 'bg-fill text-label'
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
        <h2 className="mb-1.5 px-4 text-[12px] font-medium uppercase tracking-wide text-label2">
          Korunacak Dersler
        </h2>
        <div className="inset-card group-divider">
          {PROTECT_OPTIONS.map((opt) => {
            const on = activeProfile.protect.includes(opt.key);
            const note =
              opt.key === 'HIDDEN' && analysis.hidden.length > 0
                ? `${opt.note} (${analysis.hidden.length} tespit)`
                : opt.note;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() =>
                  onUpdateProfile({ protect: toggleItem<ProtectKey>(activeProfile.protect, opt.key) })
                }
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-fill/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] text-label">{opt.label}</div>
                  {note && <div className="tnum mt-0.5 text-[12px] text-label2">{note}</div>}
                </div>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center ${
                    on ? 'text-accent' : 'text-transparent'
                  }`}
                >
                  <Check size={18} strokeWidth={2.25} />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Zaman Modları */}
      <section>
        <h2 className="mb-1.5 px-4 text-[12px] font-medium uppercase tracking-wide text-label2">
          Zaman Modları
        </h2>
        <div className="inset-card group-divider">
          {MODE_OPTIONS.map((opt) => {
            const on = activeProfile.modes.includes(opt.key);
            const desc =
              opt.key === 'ogle' ? `${lunchText} sıfır kayıp bilgisi` : opt.desc;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  const next = toggleItem<ModeKey>(activeProfile.modes, opt.key);
                  if (next.length > 0) onUpdateProfile({ modes: next });
                }}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-fill/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] text-label">{opt.label}</div>
                  <div className="tnum mt-0.5 text-[12px] text-label2">{desc}</div>
                </div>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center ${
                    on ? 'text-accent' : 'text-transparent'
                  }`}
                >
                  <Check size={18} strokeWidth={2.25} />
                </span>
              </button>
            );
          })}

          {showSlidingBounds && (
            <div className="space-y-2.5 bg-card px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[14px] text-label">Minimum ders sayısı</span>
                <Stepper
                  value={activeProfile.slidingMin}
                  min={1}
                  max={activeProfile.slidingMax}
                  onChange={(n) => onUpdateProfile({ slidingMin: n })}
                  ariaLabel="Minimum ders sayısı"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[14px] text-label">Maksimum ders sayısı</span>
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
        <h2 className="mb-1.5 px-4 text-[12px] font-medium uppercase tracking-wide text-label2">
          Optimizasyon Kriterleri
        </h2>
        <div className="inset-card group-divider">
          {CRITERION_OPTIONS.map((opt) => {
            const on = activeProfile.criteria.includes(opt.key);
            return (
              <div key={opt.key}>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateProfile({
                      criteria: toggleItem<CriterionKey>(activeProfile.criteria, opt.key),
                    })
                  }
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-fill/50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] text-label">{opt.label}</div>
                    <div className="mt-0.5 text-[12px] text-label2">{opt.desc}</div>
                  </div>
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center ${
                      on ? 'text-accent' : 'text-transparent'
                    }`}
                  >
                    <Check size={18} strokeWidth={2.25} />
                  </span>
                </button>

                {opt.key === 'zorunlu' && on && (
                  <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-0.5">
                    <span className="text-[13px] text-label2">Zorunlu şube en az kaç ders (N)</span>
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
                    <span className="text-[13px] text-label2">Minimum katılım alt sınırı (X kişi)</span>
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

      {/* CTA */}
      <div className="px-0 pt-1">
        <button
          type="button"
          onClick={onGoResults}
          disabled={classes.length === 0 || activeProfile.participants.length === 0}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-accent py-3.5 text-[16px] font-semibold text-white transition-opacity active:opacity-80 disabled:opacity-40"
        >
          <span className="tnum">
            {resultCount > 0
              ? `Sonuçları Gör (${resultCount} öneri)`
              : 'Uygun Saatleri Hesapla'}
          </span>
          <ChevronRight size={18} strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}
