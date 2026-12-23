import { useMemo, useState, type ChangeEvent } from 'react';
import {
  ChevronRight,
  FileUp,
  Search,
  Trash2,
} from 'lucide-react';
import { SCI_KEYS, SCI_LABEL } from '../lib/categories';
import { parsePdfFile } from '../lib/pdfLoader';
import type { Analysis, ClassSchedule, Sci } from '../lib/types';
import { SchedulePreviewView } from './SchedulePreviewView';

interface ProgramsTabProps {
  classes: ClassSchedule[];
  analysis: Analysis;
  overrides: Record<string, Sci | 'NONE'>;
  selectedClassName?: string | null;
  onAddClasses: (parsed: ClassSchedule[]) => void;
  onRemoveFile: (fileName: string) => void;
  onClearAll: () => void;
  onSetOverride: (abbr: string, value: Sci | 'NONE' | null) => void;
  onPreviewClass: (cls: ClassSchedule) => void;
}

type TeacherFilter = 'ALL' | 'SCI' | 'HIDDEN' | 'MANUAL';

interface UploadStatus {
  kind: 'ok' | 'warn' | 'err';
  text: string;
}

export function ProgramsTab({
  classes,
  analysis,
  overrides,
  selectedClassName,
  onAddClasses,
  onRemoveFile,
  onClearAll,
  onSetOverride,
  onPreviewClass,
}: ProgramsTabProps) {
  const [busy, setBusy] = useState(false);
  const [statuses, setStatuses] = useState<UploadStatus[]>([]);
  const [query, setQuery] = useState('');
  const [teacherFilter, setTeacherFilter] = useState<TeacherFilter>('ALL');
  const [confirmClear, setConfirmClear] = useState(false);
  const [showAllHidden, setShowAllHidden] = useState(false);

  const handleFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (!fileList.length) return;

    setBusy(true);
    const reports: UploadStatus[] = [];
    const loaded: ClassSchedule[] = [];

    for (const file of fileList) {
      try {
        const rep = await parsePdfFile(file);
        if (rep.classes.length === 0) {
          reports.push({
            kind: 'err',
            text: `${file.name}: MEB/Bilsa formatında şube sayfası bulunamadı.`,
          });
        } else {
          loaded.push(...rep.classes);
          const skipText = rep.skipped.length ? ` (${rep.skipped.length} sayfa atlandı)` : '';
          reports.push({
            kind: rep.skipped.length ? 'warn' : 'ok',
            text: `${file.name}: ${rep.classes.length}/${rep.pages} şube okundu${skipText}.`,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Bilinmeyen hata';
        reports.push({
          kind: 'err',
          text: `${file.name}: Okunamadı (${msg}).`,
        });
      }
    }

    if (loaded.length > 0) onAddClasses(loaded);
    setStatuses(reports);
    setBusy(false);
  };

  const filesSummary = useMemo(() => {
    const map = new Map<string, { file: string; count: number; date: string; grades: Set<number> }>();
    for (const c of classes) {
      const cur = map.get(c.sourceFile) ?? {
        file: c.sourceFile,
        count: 0,
        date: c.date,
        grades: new Set<number>(),
      };
      cur.count++;
      if (!cur.date && c.date) cur.date = c.date;
      if (c.grade) cur.grades.add(c.grade);
      map.set(c.sourceFile, cur);
    }
    return [...map.values()].sort((a, b) => a.file.localeCompare(b.file, 'tr', { numeric: true }));
  }, [classes]);

  const byGrade = useMemo(() => {
    const map = new Map<number, ClassSchedule[]>();
    for (const c of classes) {
      const g = c.grade || 0;
      const list = map.get(g) ?? [];
      list.push(c);
      map.set(g, list);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [classes]);

  const activeClass = useMemo(() => {
    if (!classes.length) return null;
    if (selectedClassName) {
      const hit = classes.find((c) => c.name === selectedClassName);
      if (hit) return hit;
    }
    return classes[0];
  }, [classes, selectedClassName]);

  const hiddenTeachers = useMemo(
    () => new Set(analysis.hidden.map((h) => h.teacher)),
    [analysis.hidden],
  );

  const teacherList = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return Object.values(analysis.teachers)
      .filter((t) => {
        if (teacherFilter === 'SCI' && !t.effective) return false;
        if (teacherFilter === 'HIDDEN' && !hiddenTeachers.has(t.abbr)) return false;
        if (teacherFilter === 'MANUAL' && !overrides[t.abbr]) return false;
        if (!q) return true;
        return (
          t.abbr.toLocaleLowerCase('tr-TR').includes(q) ||
          t.fullName.toLocaleLowerCase('tr-TR').includes(q) ||
          t.codes.some((code) => code.toLocaleLowerCase('tr-TR').includes(q))
        );
      })
      .sort((a, b) => {
        const ha = hiddenTeachers.has(a.abbr) ? 0 : a.effective ? 1 : 2;
        const hb = hiddenTeachers.has(b.abbr) ? 0 : b.effective ? 1 : 2;
        if (ha !== hb) return ha - hb;
        return (a.fullName || a.abbr).localeCompare(b.fullName || b.abbr, 'tr');
      });
  }, [analysis.teachers, hiddenTeachers, overrides, query, teacherFilter]);

  const shownHidden = showAllHidden ? analysis.hidden : analysis.hidden.slice(0, 12);

  return (
    <div className="space-y-6 pb-8 md:grid md:grid-cols-[minmax(300px,0.86fr)_minmax(0,1.14fr)] md:items-start md:gap-6 md:space-y-0">
      {/* SOL PANEL: PDF Yükleme, Yüklenen Dosyalar, Şubeler */}
      <div className="space-y-6">
        <section>
          <h2 className="mb-2 px-1 text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
            Ders Programı PDF
          </h2>
          <div className="surface-card space-y-3.5 p-4">
            <p className="text-[13.5px] leading-relaxed text-label2">
              9, 10, 11 ve 12. sınıf MEB/Bilsa PDF dosyalarını seçin. Tüm okuma ve gizli branş analizi cihazda çevrimdışı yapılır.
            </p>

            <label className="press-scale flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent text-[14.5px] font-semibold text-white">
              <FileUp size={17} strokeWidth={1.75} />
              <span>{busy ? 'PDF Okunuyor...' : 'PDF Seç (Tekli veya Çoklu)'}</span>
              <input
                type="file"
                accept=".pdf,application/pdf"
                multiple
                disabled={busy}
                onChange={handleFiles}
                className="sr-only"
              />
            </label>

            {statuses.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {statuses.map((st, i) => (
                  <p
                    key={i}
                    className={`text-[12px] font-medium ${
                      st.kind === 'ok'
                        ? 'text-green'
                        : st.kind === 'warn'
                          ? 'text-orange'
                          : 'text-red'
                    }`}
                  >
                    {st.text}
                  </p>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Yüklenen Dosyalar */}
        {filesSummary.length > 0 && (
          <section>
            <div className="mb-2 flex items-center justify-between px-1">
              <h2 className="text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
                Yüklenen Dosyalar ({filesSummary.length})
              </h2>
              <button
                type="button"
                onClick={() => {
                  if (confirmClear) {
                    onClearAll();
                    setConfirmClear(false);
                    setStatuses([]);
                  } else {
                    setConfirmClear(true);
                  }
                }}
                className="press-scale text-[12px] font-medium text-label3 hover:text-red active:text-red"
              >
                {confirmClear ? <span className="font-semibold text-red">Tümünü Sil?</span> : 'Temizle'}
              </button>
            </div>
            <div className="surface-card group-divider">
              {filesSummary.map((f) => (
                <div
                  key={f.file}
                  className="flex min-h-[54px] items-center justify-between gap-2 pl-4 pr-1.5"
                >
                  <div className="min-w-0 flex-1 py-2">
                    <div className="truncate text-[14px] font-medium text-label">{f.file}</div>
                    <div className="tnum mt-0.5 text-[12px] text-label3">
                      {f.count} şube
                      {f.grades.size > 0 && ` · ${[...f.grades].sort((a, b) => a - b).join(', ')}. sınıf`}
                      {f.date && ` · ${f.date}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveFile(f.file)}
                    className="press-scale flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-label3 hover:text-red active:text-red"
                    aria-label={`${f.file} dosyasını kaldır`}
                  >
                    <Trash2 size={16} strokeWidth={1.75} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Şube Grid */}
        {byGrade.length > 0 && (
          <section>
            <h2 className="mb-2 px-1 text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
              Şubeler ({classes.length})
            </h2>
            <div className="surface-card space-y-4 p-4">
              {byGrade.map(([grade, list]) => (
                <div key={grade}>
                  <div className="tnum mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-label3">
                    {grade ? `${grade}. Sınıf` : 'Diğer'} ({list.length})
                  </div>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 md:grid-cols-3 lg:grid-cols-4">
                    {list.map((cls) => {
                      const isActive = activeClass?.name === cls.name;
                      return (
                        <button
                          key={cls.name}
                          type="button"
                          onClick={() => onPreviewClass(cls)}
                          className={`press-scale tnum flex min-h-[42px] items-center justify-center gap-0.5 rounded-xl px-2 text-[13.5px] font-semibold ${
                            isActive
                              ? 'bg-fill text-label md:bg-accent md:text-white'
                              : 'bg-fill text-label hover:bg-hover'
                          }`}
                        >
                          <span>{cls.name}</span>
                          <ChevronRight size={13} strokeWidth={1.75} className="text-label3 md:hidden" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* SAĞ PANEL: Tablet'te canlı şube programı + Gizli FKB/Mat + Öğretmen Branşları */}
      <div className="space-y-6">
        {activeClass && (
          <div className="hidden md:block">
            <SchedulePreviewView schedule={activeClass} analysis={analysis} showHeader />
          </div>
        )}

        {/* Gizli FKB/Mat Tespitleri */}
        {classes.length > 0 && (
          <section>
            <h2 className="mb-2 px-1 text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
              Gizli FKB/Mat Tespitleri ({analysis.hidden.length})
            </h2>
            <div className="surface-card group-divider">
              {analysis.hidden.length === 0 ? (
                <div className="px-4 py-4 text-[13.5px] text-label2">
                  Mevcut öğretmen branşlarına göre gizli seçmeli ders tespit edilmedi.
                </div>
              ) : (
                <>
                  {shownHidden.map((h) => (
                    <div
                      key={`${h.className}-${h.code}-${h.teacher}`}
                      className="flex items-start justify-between gap-2 px-4 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="tnum text-[14px] font-semibold text-label">
                            {h.className}
                          </span>
                          <span className="text-[13.5px] font-medium text-accent">{h.code}</span>
                          <span
                            className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-orange"
                            style={{ background: 'var(--orange-soft)' }}
                          >
                            Gizli {SCI_LABEL[h.branch]}
                          </span>
                        </div>
                        <div className="truncate text-[12px] text-label3">
                          {h.lessonName || 'Seçmeli ders'} · {h.teacherName || h.teacher} ({h.teacher})
                        </div>
                      </div>
                      <span className="tnum shrink-0 text-[12px] font-medium text-label2">
                        {h.hours} sa
                      </span>
                    </div>
                  ))}
                  {analysis.hidden.length > 12 && (
                    <button
                      type="button"
                      onClick={() => setShowAllHidden((v) => !v)}
                      className="tap-motion min-h-[44px] w-full text-center text-[13.5px] font-medium text-accent hover:bg-hover/60"
                    >
                      {showAllHidden
                        ? 'Daha az göster'
                        : `Tümünü göster (${analysis.hidden.length})`}
                    </button>
                  )}
                </>
              )}
            </div>
          </section>
        )}

        {/* Öğretmen Branş Düzenleme */}
        {classes.length > 0 && (
          <section>
            <h2 className="mb-2 px-1 text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
              Öğretmen Branşları
            </h2>
            <div className="surface-card group-divider">
              <div className="space-y-3 px-4 py-3">
                <div className="flex min-h-[38px] items-center gap-2.5 border-b border-[var(--sep)] pb-2">
                  <Search size={15} strokeWidth={1.75} className="shrink-0 text-label3" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Öğretmen adı, kısaltma veya ders kodu..."
                    className="min-w-0 flex-1 bg-transparent text-[14px] text-label placeholder:text-label3 focus:outline-none"
                  />
                </div>
                <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
                  {(
                    [
                      ['ALL', 'Tümü'],
                      ['HIDDEN', 'Gizli Dersli'],
                      ['SCI', 'Fen/Mat'],
                      ['MANUAL', 'Manuel'],
                    ] as [TeacherFilter, string][]
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTeacherFilter(k)}
                      className={`press-scale min-h-[34px] shrink-0 rounded-full px-3 text-[12px] font-medium ${
                        teacherFilter === k
                          ? 'bg-accent text-white'
                          : 'bg-fill text-label2 hover:text-label'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {teacherList.length === 0 ? (
                <div className="px-4 py-5 text-[13px] text-label2">
                  Aramaya uygun öğretmen bulunamadı.
                </div>
              ) : (
                teacherList.map((t) => {
                  const countsText = SCI_KEYS.filter((k) => t.counts[k] > 0)
                    .map((k) => `${SCI_LABEL[k].slice(0, 3)}:${t.counts[k]}`)
                    .join(' ');
                  const manualVal = overrides[t.abbr] ?? 'AUTO';
                  return (
                    <div
                      key={t.abbr}
                      className="flex min-h-[54px] items-center justify-between gap-3 px-4 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-medium text-label">
                          {t.fullName || t.abbr}
                        </div>
                        <div className="tnum truncate text-[12px] text-label3">
                          {t.abbr}
                          {countsText ? ` · ${countsText}` : ' · Fen/Mat yok'}
                          {overrides[t.abbr] ? ' · Manuel' : ''}
                        </div>
                      </div>

                      <select
                        value={manualVal}
                        onChange={(e) => {
                          const v = e.target.value;
                          onSetOverride(t.abbr, v === 'AUTO' ? null : (v as Sci | 'NONE'));
                        }}
                        aria-label={`${t.fullName || t.abbr} branş seçimi`}
                        className="min-h-[36px] shrink-0 rounded-xl bg-fill px-2.5 text-[12.5px] font-medium text-label focus:outline-none"
                      >
                        <option value="AUTO">
                          Oto ({t.detected ? SCI_LABEL[t.detected] : 'Yok'})
                        </option>
                        {SCI_KEYS.map((k) => (
                          <option key={k} value={k}>
                            {SCI_LABEL[k]}
                          </option>
                        ))}
                        <option value="NONE">Fen/Mat Değil</option>
                      </select>
                    </div>
                  );
                })
              )}
            </div>
            <p className="mt-2 px-1 text-[12px] text-label3">
              Branş değişikliği tüm şubelerdeki gizli ders tespitlerini ve öneri puanlarını anında günceller.
            </p>
          </section>
        )}

        {!activeClass && (
          <div className="hidden surface-card px-6 py-16 text-center text-[14px] text-label2 md:block">
            Haftalık ders programı ve gizli FKB/Mat analizini görmek için soldan PDF yükleyin.
          </div>
        )}
      </div>
    </div>
  );
}
