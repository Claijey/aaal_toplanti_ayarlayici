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
import { PetitionPreviewModal } from './PetitionPreviewModal';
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

  // Seçili toplantı planı (Sonuçlar'dan seçilen veya en iyi 1. öneri)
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
          text: share && res.shared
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
    <div className="space-y-5 pb-6">
      {/* Kulüp Profili ve Seçili Plan */}
      <section>
        <h2 className="mb-1.5 px-4 text-[12px] font-medium uppercase tracking-wide text-label2">
          Aktif Kulüp ve Toplantı Planı
        </h2>
        <div className="inset-card group-divider">
          {profiles.length > 1 && (
            <div className="flex gap-2 overflow-x-auto px-4 py-3">
              {profiles.map((p) => {
                const active = p.id === activeProfile.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectProfile(p.id)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-[14px] font-medium transition-colors ${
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
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] text-label2">Önce ders programı PDF dosyalarını yükleyin.</p>
                <button
                  type="button"
                  onClick={onGoPrograms}
                  className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-semibold text-white"
                >
                  Programlar
                </button>
              </div>
            ) : result.candidates.length === 0 ? (
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] text-label2">
                  Rapor oluşturmak için en az bir katılımcı şube seçip plan hesaplayın.
                </p>
                <button
                  type="button"
                  onClick={onGoResults}
                  className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-semibold text-white"
                >
                  Sonuçlar
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-[12px] font-medium text-label2">
                  Raporlanacak Toplantı Saati
                </label>
                <select
                  value={selectedCandidate?.key ?? ''}
                  onChange={(e) => onUpdateProfile({ selectedPlanKey: e.target.value })}
                  className="tnum w-full rounded-xl bg-fill px-3 py-2.5 text-[14px] font-medium text-label focus:outline-none"
                >
                  {result.candidates.slice(0, 30).map((c, idx) => (
                    <option key={c.key} value={c.key}>
                      #{idx + 1} · {c.dayName} · {timeRange(c)} ({periodRange(c)}) · Skor {c.score.toFixed(1).replace('.', ',')}
                    </option>
                  ))}
                </select>
                {selectedCandidate && (
                  <p className="tnum text-[12px] text-label2">
                    Seçili: {selectedCandidate.dayName}, {timeRange(selectedCandidate)} ({periodRange(selectedCandidate)})
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Üye Kadrosu (Roster) */}
      <section>
        <div className="mb-1.5 flex items-center justify-between px-4">
          <h2 className="tnum text-[12px] font-medium uppercase tracking-wide text-label2">
            Üye Kadrosu ({activeProfile.members.length} öğrenci · {rosterClassCount} şube)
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
              className={`text-[12px] font-medium text-red ${confirmClear ? 'font-semibold' : ''}`}
            >
              {confirmClear ? 'Tümünü Sil?' : 'Temizle'}
            </button>
          )}
        </div>

        <div className="inset-card group-divider">
          {/* Planla Senkronizasyon Barı */}
          <div className="flex items-center justify-between gap-2 px-4 py-2.5">
            <button
              type="button"
              onClick={() => onUpdateProfile({ autoSyncRoster: !activeProfile.autoSyncRoster })}
              className="flex items-center gap-2 text-left"
            >
              <span
                className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                  activeProfile.autoSyncRoster ? 'bg-accent' : 'bg-fill'
                }`}
              >
                <span
                  className={`h-4 w-4 rounded-full bg-white transition-transform ${
                    activeProfile.autoSyncRoster ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </span>
              <span className="text-[13px] font-medium text-label">Planla ile otomatik eşitle</span>
            </button>

            <button
              type="button"
              disabled={activeProfile.members.length === 0}
              onClick={handleSyncClick}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-fill px-2.5 py-1.5 text-[12px] font-semibold text-label active:opacity-70 disabled:opacity-40"
            >
              {syncDone ? <Check size={14} strokeWidth={1.75} /> : <RefreshCw size={13} strokeWidth={1.75} />}
              {syncDone ? 'Eşitlendi' : 'Şimdi Eşitle'}
            </button>
          </div>

          {/* Tekli / Toplu Ekleme Seçici */}
          <div className="px-4 py-3">
            <div className="grid grid-cols-2 rounded-xl bg-fill p-1">
              <button
                type="button"
                onClick={() => {
                  setAddMode('single');
                  setImportNote(null);
                }}
                className={`rounded-lg py-1.5 text-[13px] font-semibold transition-colors ${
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
                className={`rounded-lg py-1.5 text-[13px] font-semibold transition-colors ${
                  addMode === 'bulk' ? 'bg-card text-label' : 'text-label2'
                }`}
              >
                Toplu Yapıştır
              </button>
            </div>

            {addMode === 'single' ? (
              <div className="mt-3 space-y-2">
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddSingle()}
                  placeholder="Ad Soyad"
                  className="w-full rounded-xl bg-fill px-3 py-2 text-[14px] text-label placeholder:text-label2 focus:outline-none"
                />
                <div className="grid grid-cols-5 gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={studentNo}
                    onChange={(e) => setStudentNo(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddSingle()}
                    placeholder="Okul No"
                    className="tnum col-span-2 rounded-xl bg-fill px-3 py-2 text-[14px] text-label placeholder:text-label2 focus:outline-none"
                  />
                  {knownClassNames.length > 0 ? (
                    <select
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      className="tnum col-span-2 rounded-xl bg-fill px-2.5 py-2 text-[14px] font-medium text-label focus:outline-none"
                    >
                      {knownClassNames.map((cn) => (
                        <option key={cn} value={cn}>
                          {cn}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      placeholder="11İ"
                      className="tnum col-span-2 rounded-xl bg-fill px-3 py-2 text-[14px] text-label placeholder:text-label2 focus:outline-none"
                    />
                  )}
                  <button
                    type="button"
                    disabled={!fullName.trim() || !className.trim()}
                    onClick={handleAddSingle}
                    className="inline-flex items-center justify-center rounded-xl bg-accent text-[14px] font-semibold text-white active:opacity-80 disabled:opacity-40"
                    aria-label="Üye ekle"
                  >
                    <UserPlus size={17} strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                <p className="text-[12px] text-label2">
                  Her satıra bir öğrenci yapıştırın: <span className="tnum font-medium text-label">Ad Soyad - Okul No - Şube</span>
                </p>
                <textarea
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  rows={5}
                  placeholder={'Ali Yılmaz - 1425 - 11İ\nZeynep Kaya - 1034 - 10H\nEmre Demir - 1280 - 11M'}
                  className="tnum w-full resize-y rounded-xl bg-fill px-3 py-2.5 text-[13px] leading-relaxed text-label placeholder:text-label2 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!bulkText.trim()}
                  onClick={handleBulkImport}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-accent py-2.5 text-[14px] font-semibold text-white active:opacity-80 disabled:opacity-40"
                >
                  <Users size={16} strokeWidth={1.75} />
                  Listeyi İçeri Aktar
                </button>
              </div>
            )}

            {importNote && (
              <p
                className="mt-2 rounded-lg bg-fill px-3 py-1.5 text-[12px] font-medium"
                style={{ color: importNote.kind === 'ok' ? 'var(--green)' : 'var(--orange)' }}
              >
                {importNote.text}
              </p>
            )}
          </div>

          {/* Üye Listesi */}
          {sortedMembers.length > 6 && (
            <div className="px-4 py-2.5">
              <div className="flex items-center gap-2 rounded-xl bg-fill px-3 py-1.5">
                <Search size={15} strokeWidth={1.75} className="shrink-0 text-label2" />
                <input
                  type="text"
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  placeholder="Öğrenci ara..."
                  className="min-w-0 flex-1 bg-transparent text-[14px] text-label placeholder:text-label2 focus:outline-none"
                />
              </div>
            </div>
          )}

          {filteredMembers.length > 0 && (
            <div className="max-h-72 overflow-y-auto">
              {filteredMembers.map((m) => (
                <div
                  key={m.id}
                  className="hairline-t flex items-center justify-between gap-2 px-4 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-medium text-label">{m.fullName}</div>
                    <div className="tnum mt-0.5 flex items-center gap-2 text-[12px] text-label2">
                      <span className="rounded bg-fill px-1.5 py-0.5 font-semibold text-label">
                        {m.className}
                      </span>
                      <span>{m.studentNo ? `No: ${m.studentNo}` : 'No girilmedi'}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveMember(m.id)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-fill text-red active:opacity-70"
                    aria-label={`${m.fullName} sil`}
                  >
                    <Trash2 size={14} strokeWidth={1.75} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Resmi Rapor Üst Bilgileri */}
      <section>
        <h2 className="mb-1.5 px-4 text-[12px] font-medium uppercase tracking-wide text-label2">
          Rapor Üst Bilgileri
        </h2>
        <div className="inset-card group-divider">
          <div className="space-y-1 px-4 py-2.5">
            <label className="block text-[11px] font-medium text-label2">Okul Adı</label>
            <input
              type="text"
              value={activeProfile.reportMeta.schoolName}
              onChange={(e) => updateMeta({ schoolName: e.target.value })}
              placeholder={detectedSchool}
              className="w-full bg-transparent text-[14px] font-medium text-label placeholder:text-label2 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between px-4 py-2.5">
            <div>
              <div className="text-[11px] font-medium text-label2">Kulüp Adı</div>
              <div className="text-[14px] font-medium text-label">{activeProfile.name}</div>
            </div>
            <span className="text-[11px] text-label2">Aktif profilden</span>
          </div>

          <div className="space-y-1 px-4 py-2.5">
            <label className="block text-[11px] font-medium text-label2">
              Faaliyet / Toplantı Konusu
            </label>
            <input
              type="text"
              value={activeProfile.reportMeta.topic}
              onChange={(e) => updateMeta({ topic: e.target.value })}
              placeholder={`${activeProfile.name} Haftalık Planlama ve Proje Çalışması`}
              className="w-full bg-transparent text-[14px] text-label placeholder:text-label2 focus:outline-none"
            />
          </div>

          <div className="flex items-end justify-between gap-2 px-4 py-2.5">
            <div className="min-w-0 flex-1 space-y-1">
              <label className="block text-[11px] font-medium text-label2">Faaliyet Tarihi</label>
              <input
                type="text"
                value={activeProfile.reportMeta.date}
                onChange={(e) => updateMeta({ date: e.target.value })}
                placeholder={selectedCandidate ? suggestDateForWeekday(selectedCandidate.day) : 'GG.AA.YYYY'}
                className="tnum w-full bg-transparent text-[14px] text-label placeholder:text-label2 focus:outline-none"
              />
            </div>
            {selectedCandidate && (
              <button
                type="button"
                onClick={() => updateMeta({ date: suggestDateForWeekday(selectedCandidate.day) })}
                className="shrink-0 rounded-lg bg-fill px-2.5 py-1 text-[12px] font-medium text-accent active:opacity-70"
              >
                Tarih Öner
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 px-4 py-2.5">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-label2">
                Danışman Öğretmen
              </label>
              <input
                type="text"
                value={activeProfile.reportMeta.advisorName}
                onChange={(e) => updateMeta({ advisorName: e.target.value })}
                placeholder="Örn. Ayşe Demir"
                className="w-full bg-transparent text-[14px] text-label placeholder:text-label2 focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-label2">
                Branş / Ünvan
              </label>
              <input
                type="text"
                value={activeProfile.reportMeta.advisorTitle ?? ''}
                onChange={(e) => updateMeta({ advisorTitle: e.target.value })}
                placeholder="Fizik Öğretmeni"
                className="w-full bg-transparent text-[14px] text-label placeholder:text-label2 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 px-4 py-2.5">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-label2">
                Müdür / Md. Yrd. Adı
              </label>
              <input
                type="text"
                value={activeProfile.reportMeta.principalName}
                onChange={(e) => updateMeta({ principalName: e.target.value })}
                placeholder="İsteğe bağlı"
                className="w-full bg-transparent text-[14px] text-label placeholder:text-label2 focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-label2">İmza Ünvanı</label>
              <input
                type="text"
                value={activeProfile.reportMeta.principalTitle}
                onChange={(e) => updateMeta({ principalTitle: e.target.value })}
                placeholder="Okul Müdürü"
                className="w-full bg-transparent text-[14px] text-label placeholder:text-label2 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => updateMeta({ includeBlockedColumn: !activeProfile.reportMeta.includeBlockedColumn })}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-fill/50"
          >
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-medium text-label">
                Sınıfta kalacağı (FKB/Mat) dersler sütunu
              </div>
              <div className="text-[12px] text-label2">
                Öğretmen ve idare için korunan dersleri raporda göster
              </div>
            </div>
            <span
              className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                activeProfile.reportMeta.includeBlockedColumn ? 'bg-accent' : 'bg-fill'
              }`}
            >
              <span
                className={`h-4 w-4 rounded-full bg-white transition-transform ${
                  activeProfile.reportMeta.includeBlockedColumn ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={() => updateMeta({ dateInHeader: !activeProfile.reportMeta.dateInHeader })}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-fill/50"
          >
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-medium text-label">
                Tarihi üst başlıkta göster (hücrede tekrarlama)
              </div>
              <div className="text-[12px] text-label2">
                Açıkken tarih sağ üste tek sefer yazılır, satırlar saf 2 satır kalır
              </div>
            </div>
            <span
              className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                activeProfile.reportMeta.dateInHeader ? 'bg-accent' : 'bg-fill'
              }`}
            >
              <span
                className={`h-4 w-4 rounded-full bg-white transition-transform ${
                  activeProfile.reportMeta.dateInHeader ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
        </div>
      </section>

      {/* Otomatik Faaliyet İzin Listesi Önizleme */}
      {report && selectedCandidate && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-4">
            <h2 className="text-[12px] font-medium uppercase tracking-wide text-label2">
              Faaliyet İzin Raporu
            </h2>
            <span className="tnum text-[12px] text-label2">
              {report.totalExcusedHours} izinli kişi-ders
            </span>
          </div>

          {/* Görünüm seçici */}
          <div className="inset-card p-1">
            <div className="grid grid-cols-2 rounded-xl bg-fill p-1">
              <button
                type="button"
                onClick={() => setViewMode('student')}
                className={`rounded-lg py-2 text-[13px] font-semibold transition-colors ${
                  viewMode === 'student' ? 'bg-card text-label' : 'text-label2'
                }`}
              >
                Öğrenci Bazlı
              </button>
              <button
                type="button"
                onClick={() => setViewMode('period')}
                className={`rounded-lg py-2 text-[13px] font-semibold transition-colors ${
                  viewMode === 'period' ? 'bg-card text-label' : 'text-label2'
                }`}
              >
                Ders Bazlı (Yoklama)
              </button>
            </div>
          </div>

          {report.rows.length === 0 ? (
            <div className="inset-card px-4 py-6 text-center">
              <p className="text-[14px] font-medium text-label">Kadroda henüz öğrenci yok</p>
              <p className="mt-1 text-[12px] text-label2">
                Yukarıdan tek tek veya toplu yapıştırarak kulüp üyelerini ekleyin.
              </p>
            </div>
          ) : viewMode === 'student' ? (
            <div className="inset-card group-divider">
              {report.rows.map((r) => (
                <div key={r.member.id} className="space-y-1.5 px-4 py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="min-w-0 truncate text-[15px] font-semibold text-label">
                      <span className="tnum mr-1.5 text-[12px] font-medium text-label2">
                        {r.no}.
                      </span>
                      {r.member.fullName}
                    </div>
                    <span className="tnum shrink-0 rounded-md bg-fill px-2 py-0.5 text-[12px] font-semibold text-label">
                      {r.member.className}
                      {r.member.studentNo ? ` · ${r.member.studentNo}` : ''}
                    </span>
                  </div>

                  {r.missingClass ? (
                    <p className="text-[12px] font-medium" style={{ color: 'var(--orange)' }}>
                      Bu şubenin ders programı PDF dosyası yüklü değil.
                    </p>
                  ) : (
                    <>
                      <div className="text-[13px] text-label">
                        <span className="font-medium text-label2">İzinli: </span>
                        <span className="tnum font-semibold" style={{ color: 'var(--green)' }}>
                          {r.excusedPeriodsText}
                        </span>
                      </div>
                      <div className="tnum text-[12px] leading-snug text-label2">
                        <span className="font-medium text-label">Çıkacağı: </span>
                        {r.excusedLessonsText}
                      </div>
                      {activeProfile.reportMeta.includeBlockedColumn && r.blockedPeriods.length > 0 && (
                        <div className="tnum text-[12px] leading-snug" style={{ color: 'var(--orange)' }}>
                          <span className="font-medium">Sınıfta kalacağı: </span>
                          {r.blockedLessonsText}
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
                <div key={p.period.index} className="inset-card group-divider">
                  <div className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <div className="tnum text-[14px] font-semibold text-label">
                      {p.period.index}. Ders{' '}
                      <span className="font-normal text-label2">
                        ({p.period.start}–{p.period.end})
                      </span>
                    </div>
                    <span className="tnum rounded-full bg-fill px-2.5 py-0.5 text-[12px] font-semibold text-label">
                      {p.excused.length} çıkan
                    </span>
                  </div>

                  <div className="space-y-2 px-4 py-3">
                    {p.excused.length === 0 ? (
                      <p className="text-[12px] text-label2">Bu derste izinli öğrenci yok.</p>
                    ) : (
                      <div className="space-y-1">
                        {p.excused.map((e) => (
                          <div
                            key={e.member.id}
                            className="flex items-center justify-between gap-2 text-[13px]"
                          >
                            <span className="min-w-0 truncate text-label">
                              <strong className="font-semibold">{e.member.fullName}</strong>{' '}
                              <span className="tnum text-label2">
                                ({e.member.className}
                                {e.member.studentNo ? ` · ${e.member.studentNo}` : ''})
                              </span>
                            </span>
                            <span className="shrink-0 text-[12px] font-medium text-label2">
                              {e.code}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {activeProfile.reportMeta.includeBlockedColumn && p.inClass.length > 0 && (
                      <div className="hairline-t pt-2">
                        <div className="mb-1 text-[11px] font-medium text-label2">
                          Sınıfta kalanlar (FKB/Mat)
                        </div>
                        <div className="space-y-1">
                          {p.inClass.map((s) => (
                            <div
                              key={s.member.id}
                              className="flex items-center justify-between gap-2 text-[12px]"
                              style={{ color: s.hidden ? 'var(--orange)' : 'var(--label2)' }}
                            >
                              <span className="min-w-0 truncate">
                                {s.member.fullName} ({s.member.className})
                              </span>
                              <span className="shrink-0 font-medium">{s.code}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* DOCX Şablon Yönetimi */}
          <div className="pt-2">
            <div className="mb-1.5 flex items-center justify-between px-4">
              <h3 className="text-[12px] font-medium uppercase tracking-wide text-label2">
                Belge Şablonu (.docx)
              </h3>
              <button
                type="button"
                onClick={() => setTagsOpen(true)}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-accent active:opacity-70"
              >
                <Info size={14} strokeWidth={1.75} />
                Şablon Etiketleri
              </button>
            </div>
            <div className="inset-card group-divider">
              <div className="flex items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-medium text-label">
                    {customTemplate ? customTemplate.name : 'faaliyet_sablon.docx'}
                  </div>
                  <div className="text-[12px] text-label2">
                    {customTemplate
                      ? `Özel şablon aktif${customTemplate.updatedAt ? ` · ${customTemplate.updatedAt}` : ''}`
                      : 'Varsayılan AAAL resmi dilekçe şablonu'}
                  </div>
                </div>
                {customTemplate && (
                  <button
                    type="button"
                    onClick={handleResetTemplate}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-fill px-2.5 py-1.5 text-[12px] font-medium text-label active:opacity-70"
                  >
                    <RotateCcw size={13} strokeWidth={1.75} />
                    Varsayılana Dön
                  </button>
                )}
              </div>
              <div className="px-4 py-2.5">
                <label className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-fill py-2 text-[13px] font-semibold text-label active:opacity-75">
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
                    className="mt-2 text-[12px] font-medium"
                    style={{ color: templateNote.kind === 'ok' ? 'var(--green)' : 'var(--red)' }}
                  >
                    {templateNote.text}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Çıktı Butonları */}
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={docxBusy || !docxData}
                onClick={() => handleExportDocx(false)}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-accent py-3.5 text-[15px] font-semibold text-white active:opacity-80 disabled:opacity-50"
              >
                <FileDown size={18} strokeWidth={1.75} />
                {docxBusy ? 'Hazırlanıyor...' : '.docx İndir'}
              </button>
              <button
                type="button"
                disabled={!docxData}
                onClick={() => setPngPreviewOpen(true)}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-card py-3.5 text-[15px] font-semibold text-label active:opacity-75 disabled:opacity-50"
                style={{ border: '0.5px solid var(--sep)' }}
              >
                <ImageIcon size={18} strokeWidth={1.75} />
                PNG İndir
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={docxBusy || !docxData}
                onClick={() => handleExportDocx(true)}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-card py-3 text-[14px] font-semibold text-label active:opacity-75 disabled:opacity-50"
                style={{ border: '0.5px solid var(--sep)' }}
              >
                <Share2 size={16} strokeWidth={1.75} />
                Paylaş (.docx)
              </button>
              <button
                type="button"
                onClick={handleCopyText}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-card py-3 text-[14px] font-semibold text-label active:opacity-75"
                style={{ border: '0.5px solid var(--sep)' }}
              >
                {copied ? <Check size={16} strokeWidth={1.75} /> : <Copy size={16} strokeWidth={1.75} />}
                {copied ? 'Kopyalandı' : 'Metni Kopyala'}
              </button>
            </div>
            {docxStatus && (
              <p
                className="text-center text-[12px] font-medium"
                style={{ color: docxStatus.kind === 'ok' ? 'var(--green)' : 'var(--red)' }}
              >
                {docxStatus.text}
              </p>
            )}
          </div>
        </section>
      )}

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
