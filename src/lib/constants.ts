import { DEFAULT_PROTECT } from './categories';
import type { ActivityReportMeta, ClubProfile, CriterionKey, ModeKey } from './types';

export const DEFAULT_SCHOOL_NAME = 'ANKARA ATATÜRK ANADOLU LİSESİ MÜDÜRLÜĞÜ';

export function createReportMeta(clubName = 'Genel Kulüp', schoolName = ''): ActivityReportMeta {
  return {
    schoolName,
    topic: `${clubName} Haftalık Planlama ve Proje Çalışması`,
    date: '',
    advisorName: '',
    advisorTitle: 'Danışman Öğretmen',
    principalName: '',
    principalTitle: 'Okul Müdürü',
    includeBlockedColumn: true,
    dateInHeader: false,
  };
}

export const MODE_OPTIONS: { key: ModeKey; label: string; desc: string }[] = [
  { key: 'blok', label: 'Tekil/Blok Ders', desc: '1–2 ardışık ders' },
  { key: 'sabah', label: 'Öğleden Önce', desc: '1–5. ders aralığı' },
  { key: 'ogleden_sonra', label: 'Öğleden Sonra', desc: '6–8. ders aralığı' },
  { key: 'kayan', label: 'Kayan Zaman Dilimi', desc: 'Öğle arasını kesebilen esnek aralık' },
  { key: 'bolunmus', label: 'İki Oturumlu Bölünmüş Plan', desc: 'Ölü saatleri atlayan iki blok' },
  { key: 'ogle', label: 'Öğle Arası', desc: '12:00–12:45 sıfır kayıp bilgisi' },
];

export const MODE_LABEL: Record<ModeKey, string> = {
  blok: 'Tekil/Blok',
  sabah: 'Öğleden Önce',
  ogleden_sonra: 'Öğleden Sonra',
  kayan: 'Kayan Dilim',
  bolunmus: 'Bölünmüş Plan',
  ogle: 'Öğle Arası',
};

export const CRITERION_OPTIONS: { key: CriterionKey; label: string; desc: string }[] = [
  { key: 'hacim', label: 'Toplam Kişi-Ders Hacmini Maksimize Et', desc: 'Katılan üye x ders saati toplamı' },
  { key: 'ortalama', label: 'Saatlik Ortalama Katılımı Maksimize Et', desc: 'Ders başına ortalama üye sayısı' },
  { key: 'kapsam', label: 'Her Şube En Az 1 Ders Katılsın', desc: 'Seçili tüm şubelere erişim' },
  { key: 'zorunlu', label: 'Zorunlu Şube En Az N Ders Katılsın', desc: 'İşaretli şubeler için alt sınır' },
  { key: 'olu_saat', label: 'Ölü Saat Engeli', desc: 'Hiçbir saatte katılım alt sınırın altına düşmesin' },
  { key: 'izin', label: 'İzin Kolaylığı Önceliği', desc: 'Beden/Görsel/Müzik/Rehberlik lehine puanla' },
];

export const CRITERION_LABEL: Record<CriterionKey, string> = {
  hacim: 'Hacim',
  ortalama: 'Ortalama',
  kapsam: 'Tam kapsam',
  zorunlu: 'Zorunlu şube',
  olu_saat: 'Ölü saat',
  izin: 'İzin kolaylığı',
};

export const DAY_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

export function createProfile(name = 'Yeni Kulüp', id?: string): ClubProfile {
  return {
    id: id ?? `prof_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    participants: [],
    members: [],
    autoSyncRoster: false,
    selectedPlanKey: undefined,
    reportMeta: createReportMeta(name),
    protect: [...DEFAULT_PROTECT],
    modes: ['blok', 'sabah', 'ogleden_sonra', 'kayan', 'bolunmus', 'ogle'],
    slidingMin: 2,
    slidingMax: 6,
    criteria: ['hacim', 'ortalama'],
    mandatoryMinN: 1,
    deadHourMin: 1,
    days: [0, 1, 2, 3, 4],
  };
}
