import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  Check,
  Copy,
  FileDown,
  FileUp,
  Image as ImageIcon,
  Info,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  buildActivityReport,
  buildActivitySummaryText,
  createMemberId,
  parseBulkMembers,
  sortMembers,
  suggestDateForWeekday,
} from '../lib/activity';
import { copyPlainText } from '../lib/activityDocument';
import { DEFAULT_SCHOOL_NAME } from '../lib/constants';
import {
  buildDocxFileName,
  buildDocxTemplateData,
  clearCustomTemplate,
  fillDocxTemplate,
  getActiveTemplateBytes,
  loadCustomTemplate,
  saveCustomTemplate,
  saveOrShareDocx,
  type CustomTemplateRecord,
} from '../lib/docxEngine';
import { periodRange, timeRange } from '../lib/optimizer';
import type {
  ActivityReportMeta,
  Analysis,
  Candidate,
  ClassSchedule,
  ClubMember,
  ClubProfile,
  OptimizeResult,
} from '../lib/types';
import { IosSwitch } from './IosSwitch';
import { PetitionPreviewModal } from './PetitionPreviewModal';
import { PetitionPreviewView } from './PetitionPreviewView';
import { TemplateTagsModal } from './TemplateTagsModal';

interface ActivityTabProps {
  classes: ClassSchedule[];
  analysis: Analysis;
  profiles: ClubProfile[];
  activeProfile: ClubProfile;
  result: OptimizeResult;
  onSelectProfile: (id: string) => void;
  onUpdateProfile: (patch: Partial<ClubProfile>) => void;
  onSetMembers: (members: ClubMember[]) => void;
  onSyncRoster: () => void;
  onGoResults: () => void;
  onGoPrograms: () => void;
}

type AddMode = 'single' | 'bulk';
type ViewMode = 'student' | 'period';

export function ActivityTab({
  classes,
  analysis,
  profiles,
  activeProfile,
  result,
  onSelectProfile,
  onUpdateProfile,
  onSetMembers,
  onSyncRoster,
  onGoResults,
  onGoPrograms,
}: ActivityTabProps) {
  const [addMode, setAddMode] = useState<AddMode>('single');
  const [viewMode, setViewMode] = useState<ViewMode>('student');
  const [fullName, setFullName] = useState('');
  const [studentNo, setStudentNo] = useState('');
  const [className, setClassName] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [importNote, setImportNote] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const [memberQuery, setMemberQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [syncDone, setSyncDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [pngPreviewOpen, setPngPreviewOpen] = useState(false);
  const [customTemplate, setCustomTemplate] = useState<CustomTemplateRecord | null>(() =>
    loadCustomTemplate(),
  );
  const [templateNote, setTemplateNote] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [docxBusy, setDocxBusy] = useState(false);
  const [docxStatus, setDocxStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const knownClassNames = useMemo(() => classes.map((c) => c.name), [classes]);

  useEffect(() => {
    if (!className && knownClassNames.length > 0) {
      setClassName(knownClassNames[0]);
    }
  }, [className, knownClassNames]);

  const selectedCandidate: Candidate | null = useMemo(() => {
    if (!result.candidates.length) return null;
    if (activeProfile.selectedPlanKey) {
      const hit = result.candidates.find((c) => c.key === activeProfile.selectedPlanKey);
      if (hit) return hit;
    }
    return result.candidates[0];
  }, [result.candidates, activeProfile.selectedPlanKey]);

  const detectedSchool = useMemo(
    () => classes.find((c) => c.schoolName)?.schoolName || DEFAULT_SCHOOL_NAME,
    [classes],
  );

  const effectiveMeta: ActivityReportMeta = useMemo(
    () => ({
      ...activeProfile.reportMeta,
      schoolName: activeProfile.reportMeta.schoolName || detectedSchool,
      date:
        activeProfile.reportMeta.date ||
        (selectedCandidate ? suggestDateForWeekday(selectedCandidate.day) : ''),
    }),
    [activeProfile.reportMeta, detectedSchool, selectedCandidate],
  );

  const report = useMemo(
    () =>
      selectedCandidate
        ? buildActivityReport(selectedCandidate, activeProfile, classes, analysis)
        : null,
    [selectedCandidate, activeProfile, classes, analysis],
  );

  const docxData = useMemo(
    () =>
      report && selectedCandidate
        ? buildDocxTemplateData(report, effectiveMeta, selectedCandidate, activeProfile.name)
        : null,
    [report, effectiveMeta, selectedCandidate, activeProfile.name],
  );

  const sortedMembers = useMemo(() => sortMembers(activeProfile.members), [activeProfile.members]);

  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLocaleLowerCase('tr-TR');
    if (!q) return sortedMembers;
    return sortedMembers.filter(
      (m) =>
        m.fullName.toLocaleLowerCase('tr-TR').includes(q) ||
        m.studentNo.toLocaleLowerCase('tr-TR').includes(q) ||
        m.className.toLocaleLowerCase('tr-TR').includes(q),
    );
  }, [sortedMembers, memberQuery]);

  const rosterClassCount = useMemo(
    () => new Set(activeProfile.members.map((m) => m.className)).size,
    [activeProfile.members],
  );

  const updateMeta = (patch: Partial<ActivityReportMeta>) => {
    onUpdateProfile({
      reportMeta: {
        ...activeProfile.reportMeta,
        ...patch,
      },
    });
  };

  const handleAddSingle = () => {
    const name = fullName.trim();
    const cls = className.trim().toLocaleUpperCase('tr-TR');
    if (!name || !cls) return;
    const next: ClubMember = {
      id: createMemberId(),
      fullName: name,
      studentNo: studentNo.replace(/[^\d]/g, ''),
      className: cls,
    };
    onSetMembers([...activeProfile.members, next]);
    setFullName('');
    setStudentNo('');
    setImportNote({ kind: 'ok', text: `${name} (${cls}) kadroya eklendi.` });
  };

  const handleBulkImport = () => {
    if (!bulkText.trim()) return;
    const res = parseBulkMembers(bulkText, knownClassNames);
    if (res.added.length > 0) {
      onSetMembers([...activeProfile.members, ...res.added]);
      setBulkText('');
    }
    if (res.added.length === 0) {
      setImportNote({
        kind: 'warn',
        text: 'Geçerli satır bulunamadı. Örnek biçim: Ali Yılmaz - 1425 - 11İ',
      });
    } else if (res.skipped.length > 0) {
      setImportNote({
        kind: 'warn',
        text: `${res.added.length} öğrenci eklendi, ${res.skipped.length} satır atlandı.`,
      });
    } else {
      setImportNote({
        kind: 'ok',
        text: `${res.added.length} öğrenci toplu olarak kadroya eklendi.`,
      });
    }
  };

  const handleRemoveMember = (id: string) => {
    onSetMembers(activeProfile.members.filter((m) => m.id !== id));
  };

  const handleSyncClick = () => {
    onSyncRoster();
    setSyncDone(true);
    setTimeout(() => setSyncDone(false), 1800);
  };

  const handleCopyText = async () => {
    if (!report || !selectedCandidate) return;
    const text = buildActivitySummaryText(report, effectiveMeta, selectedCandidate, activeProfile.name);
    const ok = await copyPlainText(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleUploadTemplate = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const res = saveCustomTemplate(file.name, bytes);
      if (res.ok && res.record) {
        setCustomTemplate(res.record);
        setTemplateNote({ kind: 'ok', text: `Özel şablon kaydedildi: ${res.record.name}` });
      } else {
        setTemplateNote({ kind: 'err', text: res.error || 'Şablon yüklenemedi.' });
      }
    } catch (err) {
      setTemplateNote({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Dosya okunamadı.',
      });
    }
  };

  const handleResetTemplate = () => {
    clearCustomTemplate();
    setCustomTemplate(null);
    setTemplateNote({ kind: 'ok', text: 'Varsayılan okul şablonuna (faaliyet_sablon.docx) dönüldü.' });
  };

  const handleExportDocx = async (share: boolean) => {
    if (!docxData) return;
    setDocxBusy(true);
    setDocxStatus(null);
    try {
      const templateBytes = await getActiveTemplateBytes(customTemplate);
      const filled = fillDocxTemplate(templateBytes, docxData);
      const fileName = buildDocxFileName(docxData.tarih);
      const res = await saveOrShareDocx(filled, fileName, share);
      if (res.ok) {
        setDocxStatus({
          kind: 'ok',
          text:
            share && res.shared
              ? `Kaydedildi ve paylaşıldı: ${res.location}`
              : `Kaydedildi: ${res.location}`,
        });
      } else {
        setDocxStatus({ kind: 'err', text: res.error || 'Belge kaydedilemedi.' });
      }
    } catch (err) {
      setDocxStatus({
        kind: 'err',
        text: err instanceof Error ? `Belge oluşturulamadı: ${err.message}` : 'Belge oluşturulamadı.',
      });
    } finally {
      setDocxBusy(false);
    }
  };

  return (
    <div className="pb-8 md:grid md:grid-cols-[minmax(350px,0.96fr)_minmax(0,1.04fr)] md:items-start md:gap-6">
      {/* SOL PANEL: Plan, Kadro, iOS Ayarlar Formu, Şablon, Döküm */}
      <div className="space-y-6">
        {/* Aktif Kulüp ve Plan Seçici */}
        <section>
          <h2 className="mb-2 px-1 text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
            Toplantı Planı
          </h2>
          <div className="surface-card group-divider">
            {profiles.length > 1 && (
              <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-3 md:hidden">
                {profiles.map((p) => {
                  const active = p.id === activeProfile.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectProfile(p.id)}
                      className={`press-scale min-h-[36px] shrink-0 rounded-full px-3.5 text-[13px] font-medium ${
                        active ? 'bg-accent text-white' : 'bg-fill text-label'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="px-4 py-3">
              {classes.length === 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[13px] text-label2">Önce ders programı PDF dosyalarını yükleyin.</p>
                  <button
                    type="button"
                    onClick={onGoPrograms}
                    className="press-scale min-h-[38px] shrink-0 rounded-xl bg-accent px-3.5 text-[12px] font-semibold text-white"
                  >
                    Programlar
                  </button>
                </div>
              ) : result.candidates.length === 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[13px] text-label2">
                    Rapor için önce Planla sekmesinden katılımcı şube seçin.
                  </p>
                  <button
                    type="button"
                    onClick={onGoResults}
                    className="press-scale min-h-[38px] shrink-0 rounded-xl bg-accent px-3.5 text-[12px] font-semibold text-white"
                  >
                    Sonuçlar
                  </button>
                </div>
              ) : (
                <div className="space-y-1">
                  <label
                    htmlFor="activity-plan-select"
                    className="block text-[11px] font-medium text-label3"
                  >
                    Raporlanacak Toplantı Saati
                  </label>
                  <select
                    id="activity-plan-select"
                    value={selectedCandidate?.key ?? ''}
                    onChange={(e) => onUpdateProfile({ selectedPlanKey: e.target.value })}
                    className="tnum min-h-[36px] w-full bg-transparent text-[14px] font-medium text-label focus:outline-none"
                  >
                    {result.candidates.slice(0, 30).map((c, idx) => (
                      <option key={c.key} value={c.key}>
                        #{idx + 1} · {c.dayName} · {timeRange(c)} ({periodRange(c)}) ·{' '}
                        {c.score.toFixed(1).replace('.', ',')}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Üye Kadrosu */}
        <section>
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="tnum text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
              Üye Kadrosu ({activeProfile.members.length} · {rosterClassCount} şube)
            </h2>
            {activeProfile.members.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (confirmClear) {
                    onSetMembers([]);
                    setConfirmClear(false);
                  } else {
                    setConfirmClear(true);
                  }
                }}
                className="press-scale text-[12px] font-medium text-label3 hover:text-red active:text-red"
              >
                {confirmClear ? <span className="text-red font-semibold">Tümünü Sil?</span> : 'Temizle'}
              </button>
            )}
          </div>

          <div className="surface-card group-divider">
            {/* Otomatik eşitleme satırı — Gerçek iOS Switch */}
            <div className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium text-label">
                  Planla ile otomatik eşitle
                </div>
                <div className="text-[11.5px] text-label3">
                  Üye eklenince şube sayıları güncellenir
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                {activeProfile.members.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSyncClick}
                    className="press-scale inline-flex h-8 w-8 items-center justify-center rounded-lg text-accent hover:bg-hover"
                    aria-label="Şimdi eşitle"
                    title="Şimdi eşitle"
                  >
                    {syncDone ? (
                      <Check size={16} strokeWidth={2} className="text-green" />
                    ) : (
                      <RefreshCw size={15} strokeWidth={1.75} />
                    )}
                  </button>
                )}
                <IosSwitch
                  checked={Boolean(activeProfile.autoSyncRoster)}
                  ariaLabel="Planla ile otomatik eşitle"
                  onChange={(next) => onUpdateProfile({ autoSyncRoster: next })}
                />
              </div>
            </div>

            {/* Segmented Control: Tekli / Toplu */}
            <div className="px-4 py-3">
              <div className="grid grid-cols-2 rounded-xl bg-fill p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAddMode('single');
                    setImportNote(null);
                  }}
                  className={`tap-motion min-h-[34px] rounded-[9px] text-[13px] font-semibold ${
                    addMode === 'single' ? 'bg-card text-label' : 'text-label2'
                  }`}
                >
                  Tekli Ekle
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMode('bulk');
                    setImportNote(null);
                  }}
                  className={`tap-motion min-h-[34px] rounded-[9px] text-[13px] font-semibold ${
                    addMode === 'bulk' ? 'bg-card text-label' : 'text-label2'
                  }`}
                >
                  Toplu Yapıştır
                </button>
              </div>
            </div>

            {/* iOS Ayarlar tarzı tek parça giriş satırları (kutu içi kutu yok) */}
            {addMode === 'single' ? (
              <div className="group-divider">
                <div className="flex min-h-[46px] items-center gap-3 px-4">
                  <label htmlFor="member-name" className="w-20 shrink-0 text-[13px] text-label2">
                    Ad Soyad
                  </label>
                  <input
                    id="member-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddSingle()}
                    placeholder="Örn. Ali Yılmaz"
                    className="min-h-[44px] min-w-0 flex-1 bg-transparent text-[14px] text-label placeholder:text-label3 focus:outline-none"
                  />
                </div>
                <div className="flex min-h-[46px] items-center gap-3 px-4">
                  <label htmlFor="member-no" className="w-20 shrink-0 text-[13px] text-label2">
                    Okul No
                  </label>
                  <input
                    id="member-no"
                    type="text"
                    inputMode="numeric"
                    value={studentNo}
                    onChange={(e) => setStudentNo(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddSingle()}
                    placeholder="1425"
                    className="tnum min-h-[44px] min-w-0 flex-1 bg-transparent text-[14px] text-label placeholder:text-label3 focus:outline-none"
                  />
                </div>
                <div className="flex min-h-[46px] items-center justify-between gap-3 px-4 py-1">
                  <label htmlFor="member-cls" className="w-20 shrink-0 text-[13px] text-label2">
                    Şube
                  </label>
                  {knownClassNames.length > 0 ? (
                    <select
                      id="member-cls"
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      className="tnum min-h-[40px] min-w-0 flex-1 bg-transparent text-[14px] font-medium text-label focus:outline-none"
                    >
                      {knownClassNames.map((cn) => (
                        <option key={cn} value={cn}>
                          {cn}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="member-cls"
                      type="text"
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      placeholder="11İ"
                      className="tnum min-h-[40px] min-w-0 flex-1 bg-transparent text-[14px] text-label placeholder:text-label3 focus:outline-none"
                    />
                  )}
                  <button
                    type="button"
                    disabled={!fullName.trim() || !className.trim()}
                    onClick={handleAddSingle}
                    className="press-scale inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-[13px] font-semibold text-white disabled:opacity-40"
                  >
                    <UserPlus size={15} strokeWidth={1.75} />
                    Ekle
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 px-4 py-3">
                <p className="text-[12px] text-label2">
                  Satır başına bir öğrenci:{' '}
                  <span className="tnum font-medium text-label">Ad Soyad - Okul No - Şube</span>
                </p>
                <textarea
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  rows={5}
                  placeholder={
                    'Ali Yılmaz - 1425 - 11İ\nZeynep Kaya - 1034 - 10H\nEmre Demir - 1280 - 11M'
                  }
                  className="tnum w-full resize-y bg-transparent py-1 text-[13px] leading-relaxed text-label placeholder:text-label3 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!bulkText.trim()}
                  onClick={handleBulkImport}
                  className="press-scale flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-accent text-[14px] font-semibold text-white disabled:opacity-40"
                >
                  <Users size={16} strokeWidth={1.75} />
                  Listeyi İçeri Aktar
                </button>
              </div>
            )}

            {importNote && (
              <div className="px-4 py-2.5">
                <p
                  className={`text-[12px] font-medium ${
                    importNote.kind === 'ok' ? 'text-green' : 'text-orange'
                  }`}
                >
                  {importNote.text}
                </p>
              </div>
            )}

            {/* Arama */}
            {sortedMembers.length > 6 && (
              <div className="flex min-h-[44px] items-center gap-2.5 px-4">
                <Search size={15} strokeWidth={1.75} className="shrink-0 text-label3" />
                <input
                  type="text"
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  placeholder="Öğrenci ara..."
                  className="min-h-[40px] min-w-0 flex-1 bg-transparent text-[14px] text-label placeholder:text-label3 focus:outline-none"
                />
              </div>
            )}

            {/* Üye Listesi — çerçevesiz zarif silme ikonu */}
            {filteredMembers.length > 0 && (
              <div className="max-h-72 overflow-y-auto">
                {filteredMembers.map((m) => (
                  <div
                    key={m.id}
                    className="hairline-t flex min-h-[50px] items-center justify-between gap-2 pl-4 pr-1.5"
                  >
                    <div className="min-w-0 flex-1 py-2">
                      <div className="truncate text-[14px] font-medium text-label">{m.fullName}</div>
                      <div className="tnum mt-0.5 text-[12px] text-label3">
                        {m.className}
                        {m.studentNo ? ` · No ${m.studentNo}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(m.id)}
                      className="press-scale flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-label3 hover:text-red active:text-red"
                      aria-label={`${m.fullName} sil`}
                    >
                      <Trash2 size={16} strokeWidth={1.75} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Rapor Üst Bilgileri — iOS Ayarlar tek parça hairline listesi */}
        <section>
          <h2 className="mb-2 px-1 text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
            Dilekçe Bilgileri
          </h2>
          <div className="surface-card group-divider">
            <div className="flex min-h-[50px] items-center gap-3 px-4">
              <label htmlFor="meta-school" className="w-24 shrink-0 text-[13px] text-label2">
                Okul Adı
              </label>
              <input
                id="meta-school"
                type="text"
                value={activeProfile.reportMeta.schoolName}
                onChange={(e) => updateMeta({ schoolName: e.target.value })}
                placeholder={detectedSchool}
                className="min-h-[44px] min-w-0 flex-1 bg-transparent text-[14px] text-label placeholder:text-label3 focus:outline-none"
              />
            </div>

            <div className="flex min-h-[46px] items-center justify-between gap-3 px-4">
              <span className="w-24 shrink-0 text-[13px] text-label2">Kulüp Adı</span>
              <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-label">
                {activeProfile.name}
              </span>
              <span className="shrink-0 text-[11px] text-label3">Profilden</span>
            </div>

            <div className="flex min-h-[50px] items-center gap-3 px-4">
              <label htmlFor="meta-topic" className="w-24 shrink-0 text-[13px] text-label2">
                Konu
              </label>
              <input
                id="meta-topic"
                type="text"
                value={activeProfile.reportMeta.topic}
                onChange={(e) => updateMeta({ topic: e.target.value })}
                placeholder={`${activeProfile.name} Proje Çalışması`}
                className="min-h-[44px] min-w-0 flex-1 bg-transparent text-[14px] text-label placeholder:text-label3 focus:outline-none"
              />
            </div>

            <div className="flex min-h-[50px] items-center gap-3 px-4">
              <label htmlFor="meta-date" className="w-24 shrink-0 text-[13px] text-label2">
                Tarih
              </label>
              <input
                id="meta-date"
                type="text"
                value={activeProfile.reportMeta.date}
                onChange={(e) => updateMeta({ date: e.target.value })}
                placeholder={
                  selectedCandidate ? suggestDateForWeekday(selectedCandidate.day) : 'GG.AA.YYYY'
                }
                className="tnum min-h-[44px] min-w-0 flex-1 bg-transparent text-[14px] text-label placeholder:text-label3 focus:outline-none"
              />
              {selectedCandidate && (
                <button
                  type="button"
                  onClick={() => updateMeta({ date: suggestDateForWeekday(selectedCandidate.day) })}
                  className="press-scale shrink-0 text-[12px] font-semibold text-accent"
                >
                  Öner
                </button>
              )}
            </div>

            <div className="flex min-h-[50px] items-center gap-3 px-4">
              <label htmlFor="meta-advisor" className="w-24 shrink-0 text-[13px] text-label2">
                Danışman
              </label>
              <input
                id="meta-advisor"
                type="text"
                value={activeProfile.reportMeta.advisorName}
                onChange={(e) => updateMeta({ advisorName: e.target.value })}
                placeholder="Örn. Ayşe Demir"
                className="min-h-[44px] min-w-0 flex-1 bg-transparent text-[14px] text-label placeholder:text-label3 focus:outline-none"
              />
            </div>

            <div className="flex min-h-[50px] items-center gap-3 px-4">
              <label htmlFor="meta-adv-title" className="w-24 shrink-0 text-[13px] text-label2">
                Branş
              </label>
              <input
                id="meta-adv-title"
                type="text"
                value={activeProfile.reportMeta.advisorTitle ?? ''}
                onChange={(e) => updateMeta({ advisorTitle: e.target.value })}
                placeholder="Fizik Öğretmeni"
                className="min-h-[44px] min-w-0 flex-1 bg-transparent text-[14px] text-label placeholder:text-label3 focus:outline-none"
              />
            </div>

            <div className="flex min-h-[50px] items-center gap-3 px-4">
              <label htmlFor="meta-principal" className="w-24 shrink-0 text-[13px] text-label2">
                İdareci Adı
              </label>
              <input
                id="meta-principal"
                type="text"
                value={activeProfile.reportMeta.principalName}
                onChange={(e) => updateMeta({ principalName: e.target.value })}
                placeholder="İsteğe bağlı"
                className="min-h-[44px] min-w-0 flex-1 bg-transparent text-[14px] text-label placeholder:text-label3 focus:outline-none"
              />
            </div>

            <div className="flex min-h-[50px] items-center gap-3 px-4">
              <label htmlFor="meta-pr-title" className="w-24 shrink-0 text-[13px] text-label2">
                Ünvan
              </label>
              <input
                id="meta-pr-title"
                type="text"
                value={activeProfile.reportMeta.principalTitle}
                onChange={(e) => updateMeta({ principalTitle: e.target.value })}
                placeholder="Okul Müdürü"
                className="min-h-[44px] min-w-0 flex-1 bg-transparent text-[14px] text-label placeholder:text-label3 focus:outline-none"
              />
            </div>

            <div className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium text-label">
                  FKB/Mat dersleri sütunu
                </div>
                <div className="text-[11.5px] text-label3">
                  Sınıfta kalınacak dersleri liste görünümünde göster
                </div>
              </div>
              <IosSwitch
                checked={activeProfile.reportMeta.includeBlockedColumn}
                ariaLabel="FKB/Mat dersleri sütunu"
                onChange={(next) => updateMeta({ includeBlockedColumn: next })}
              />
            </div>

            <div className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium text-label">
                  Tarihi üst başlıkta göster
                </div>
                <div className="text-[11.5px] text-label3">
                  Tarih sağ üste yazılır, hücreler saf 2 satır kalır
                </div>
              </div>
              <IosSwitch
                checked={Boolean(activeProfile.reportMeta.dateInHeader)}
                ariaLabel="Tarihi üst başlıkta göster"
                onChange={(next) => updateMeta({ dateInHeader: next })}
              />
            </div>
          </div>
        </section>

        {/* Öğrenci / Ders Bazlı Özet */}
        {report && selectedCandidate && (
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
                İzin Dökümü
              </h2>
              <span className="tnum text-[12px] text-label3">
                {report.totalExcusedHours} izinli kişi-ders
              </span>
            </div>

            <div className="grid grid-cols-2 rounded-xl bg-fill p-1">
              <button
                type="button"
                onClick={() => setViewMode('student')}
                className={`tap-motion min-h-[36px] rounded-[9px] text-[13px] font-semibold ${
                  viewMode === 'student' ? 'bg-card text-label' : 'text-label2'
                }`}
              >
                Öğrenci Bazlı
              </button>
              <button
                type="button"
                onClick={() => setViewMode('period')}
                className={`tap-motion min-h-[36px] rounded-[9px] text-[13px] font-semibold ${
                  viewMode === 'period' ? 'bg-card text-label' : 'text-label2'
                }`}
              >
                Ders Bazlı
              </button>
            </div>

            {report.rows.length === 0 ? (
              <div className="surface-card px-4 py-6 text-center">
                <p className="text-[14px] font-medium text-label">Kadroda henüz öğrenci yok</p>
                <p className="mt-1 text-[12px] text-label2">
                  Yukarıdan tek tek veya toplu yapıştırarak kulüp üyelerini ekleyin.
                </p>
              </div>
            ) : viewMode === 'student' ? (
              <div className="surface-card group-divider">
                {report.rows.map((r) => (
                  <div key={r.member.id} className="space-y-1 px-4 py-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="min-w-0 truncate text-[14.5px] font-semibold text-label">
                        <span className="tnum mr-1.5 text-[12px] font-medium text-label3">
                          {r.no}.
                        </span>
                        {r.member.fullName}
                      </div>
                      <span className="tnum shrink-0 text-[12px] font-medium text-label2">
                        {r.member.className}
                        {r.member.studentNo ? ` · ${r.member.studentNo}` : ''}
                      </span>
                    </div>

                    {r.missingClass ? (
                      <p className="text-[12px] font-medium text-orange">
                        Bu şubenin ders programı PDF dosyası yüklü değil.
                      </p>
                    ) : (
                      <>
                        <div className="tnum text-[12.5px] text-label2">
                          <span className="font-medium text-green">{r.excusedPeriodsText}</span>
                          {' · '}
                          <span>{r.excusedLessonsText}</span>
                        </div>
                        {activeProfile.reportMeta.includeBlockedColumn &&
                          r.blockedPeriods.length > 0 && (
                            <div className="tnum text-[12px] text-orange">
                              FKB/Mat: {r.blockedLessonsText}
                            </div>
                          )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                {report.byPeriod.map((p) => (
                  <div key={p.period.index} className="surface-card group-divider">
                    <div className="flex items-center justify-between gap-2 px-4 py-2.5">
                      <div className="tnum text-[14px] font-semibold text-label">
                        {p.period.index}. Ders{' '}
                        <span className="font-normal text-label3">
                          ({p.period.start}–{p.period.end})
                        </span>
                      </div>
                      <span className="tnum text-[12px] font-medium text-label2">
                        {p.excused.length} çıkan
                      </span>
                    </div>

                    <div className="space-y-2 px-4 py-3">
                      {p.excused.length === 0 ? (
                        <p className="text-[12px] text-label3">Bu derste izinli öğrenci yok.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {p.excused.map((e) => (
                            <div
                              key={e.member.id}
                              className="flex items-center justify-between gap-2 text-[13px]"
                            >
                              <span className="min-w-0 truncate text-label">
                                <span className="font-medium">{e.member.fullName}</span>{' '}
                                <span className="tnum text-[12px] text-label3">
                                  {e.member.className}
                                </span>
                              </span>
                              <span className="shrink-0 text-[12px] text-label2">{e.code}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {activeProfile.reportMeta.includeBlockedColumn && p.inClass.length > 0 && (
                        <div className="hairline-t space-y-1 pt-2">
                          <div className="text-[11px] font-medium text-label3">
                            Sınıfta kalanlar (FKB/Mat)
                          </div>
                          {p.inClass.map((s) => (
                            <div
                              key={s.member.id}
                              className={`flex items-center justify-between gap-2 text-[12px] ${
                                s.hidden ? 'text-orange' : 'text-label2'
                              }`}
                            >
                              <span className="min-w-0 truncate">
                                {s.member.fullName} ({s.member.className})
                              </span>
                              <span className="shrink-0 font-medium">{s.code}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* DOCX Şablon Yönetimi */}
        <section>
          <div className="mb-2 flex items-center justify-between px-1">
            <h3 className="text-[12px] font-medium uppercase tracking-[0.05em] text-label2">
              Belge Şablonu (.docx)
            </h3>
            <button
              type="button"
              onClick={() => setTagsOpen(true)}
              className="press-scale inline-flex items-center gap-1 text-[12px] font-medium text-accent"
            >
              <Info size={14} strokeWidth={1.75} />
              Etiketler
            </button>
          </div>
          <div className="surface-card group-divider">
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-medium text-label">
                  {customTemplate ? customTemplate.name : 'faaliyet_sablon.docx'}
                </div>
                <div className="text-[12px] text-label3">
                  {customTemplate
                    ? `Özel şablon${customTemplate.updatedAt ? ` · ${customTemplate.updatedAt}` : ''}`
                    : 'Varsayılan AAAL resmi dilekçe şablonu'}
                </div>
              </div>
              {customTemplate && (
                <button
                  type="button"
                  onClick={handleResetTemplate}
                  className="press-scale inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-fill px-2.5 text-[12px] font-medium text-label"
                >
                  <RotateCcw size={13} strokeWidth={1.75} />
                  Sıfırla
                </button>
              )}
            </div>
            <label className="press-scale flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 px-4 text-[13.5px] font-medium text-accent hover:bg-hover/60">
              <FileUp size={15} strokeWidth={1.75} />
              <span>Özel Şablon Yükle (.docx)</span>
              <input
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={handleUploadTemplate}
                className="sr-only"
              />
            </label>
            {templateNote && (
              <p
                className={`px-4 py-2.5 text-[12px] font-medium ${
                  templateNote.kind === 'ok' ? 'text-green' : 'text-red'
                }`}
              >
                {templateNote.text}
              </p>
            )}
          </div>
        </section>

        {/* Telefon Çıktı Butonları (< 768px) */}
        {docxData && (
          <div className="space-y-2.5 pt-1 md:hidden">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={docxBusy}
                onClick={() => handleExportDocx(false)}
                className="press-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-accent text-[15px] font-semibold text-white disabled:opacity-50"
              >
                <FileDown size={18} strokeWidth={1.75} />
                {docxBusy ? 'Hazırlanıyor...' : '.docx İndir'}
              </button>
              <button
                type="button"
                onClick={() => setPngPreviewOpen(true)}
                className="press-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-card text-[15px] font-semibold text-label"
                style={{ border: '1px solid var(--sep)' }}
              >
                <ImageIcon size={18} strokeWidth={1.75} />
                PNG İndir
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={docxBusy}
                onClick={() => handleExportDocx(true)}
                className="press-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-fill text-[13.5px] font-medium text-label disabled:opacity-50"
              >
                <Share2 size={15} strokeWidth={1.75} />
                Paylaş (.docx)
              </button>
              <button
                type="button"
                onClick={handleCopyText}
                className="press-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-fill text-[13.5px] font-medium text-label"
              >
                {copied ? (
                  <Check size={15} strokeWidth={1.75} className="text-green" />
                ) : (
                  <Copy size={15} strokeWidth={1.75} />
                )}
                {copied ? 'Kopyalandı' : 'Metni Kopyala'}
              </button>
            </div>
            {docxStatus && (
              <p
                className={`text-center text-[12px] font-medium ${
                  docxStatus.kind === 'ok' ? 'text-green' : 'text-red'
                }`}
              >
                {docxStatus.text}
              </p>
            )}
          </div>
        )}
      </div>

      {/* SAĞ PANEL: Yalnızca Tablet (>= 768px) — Canlı beyaz A4 dilekçe ve indirme */}
      <div className="hidden md:block md:sticky md:top-6">
        {docxData ? (
          <PetitionPreviewView
            data={docxData}
            docxBusy={docxBusy}
            docxStatus={docxStatus}
            copied={copied}
            onDownloadDocx={() => handleExportDocx(false)}
            onShareDocx={() => handleExportDocx(true)}
            onCopyText={handleCopyText}
          />
        ) : (
          <div className="surface-card px-6 py-16 text-center text-[14px] text-label2">
            Resmi A4 dilekçe önizlemesi için önce bir toplantı planı oluşturun.
          </div>
        )}
      </div>

      {docxData && (
        <PetitionPreviewModal
          open={pngPreviewOpen}
          onClose={() => setPngPreviewOpen(false)}
          data={docxData}
        />
      )}

      <TemplateTagsModal open={tagsOpen} onClose={() => setTagsOpen(false)} />
    </div>
  );
}
