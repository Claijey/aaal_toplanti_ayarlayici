import type { Category, ProtectKey, Sci } from './types';

export const trUpper = (s: string) => s.normalize('NFC').toLocaleUpperCase('tr-TR');

export const CATEGORY_LABEL: Record<Category, string> = {
  MAT: 'Matematik',
  FIZ: 'Fizik',
  KIM: 'Kimya',
  BIY: 'Biyoloji',
  EDB: 'Edebiyat',
  DIL: 'Yabancı Dil',
  TARCOG: 'Tarih/Coğrafya',
  FELDIN: 'Felsefe/Din',
  BGMR: 'Beden/Görsel/Müzik/Rehberlik',
  SECMELI: 'Seçmeli',
};

export const SCI_LABEL: Record<Sci, string> = {
  MAT: 'Matematik',
  FIZ: 'Fizik',
  KIM: 'Kimya',
  BIY: 'Biyoloji',
};

export const SCI_KEYS: Sci[] = ['MAT', 'FIZ', 'KIM', 'BIY'];

export const PROTECT_OPTIONS: { key: ProtectKey; label: string; note?: string }[] = [
  { key: 'MAT', label: 'Matematik' },
  { key: 'FIZ', label: 'Fizik' },
  { key: 'KIM', label: 'Kimya' },
  { key: 'BIY', label: 'Biyoloji' },
  { key: 'HIDDEN', label: 'Gizli FKB/Mat', note: 'Fen/Mat öğretmeninin girdiği seçmeli dersler' },
  { key: 'EDB', label: 'Edebiyat' },
  { key: 'DIL', label: 'Yabancı Dil' },
  { key: 'TARCOG', label: 'Tarih/Coğrafya' },
  { key: 'FELDIN', label: 'Felsefe/Din' },
  { key: 'BGMR', label: 'Beden/Görsel/Müzik/Rehberlik' },
];

export const DEFAULT_PROTECT: ProtectKey[] = ['MAT', 'FIZ', 'KIM', 'BIY', 'HIDDEN'];

const SCI_CODE: [Sci, RegExp][] = [
  ['MAT', /^(SÇ|SEÇ|S)?MAT/],
  ['FIZ', /^(SÇ|SEÇ|S)?FİZ/],
  ['KIM', /^(SÇ|SEÇ|S)?KİM/],
  ['BIY', /^(SÇ|SEÇ|S)?BİY/],
];

const SCI_NAME: [Sci, string][] = [
  ['MAT', 'MATEMATİK'],
  ['FIZ', 'FİZİK'],
  ['KIM', 'KİMYA'],
  ['BIY', 'BİYOLOJİ'],
];

const LANG_WORDS = ['YABANCI DİL', 'İNGİLİZCE', 'ALMANCA', 'FRANSIZCA', 'ARAPÇA', 'RUSÇA', 'İSPANYOLCA', 'İTALYANCA', 'ÇİNCE', 'JAPONCA', 'KORECE'];
const BGMR_WORDS = ['BEDEN EĞİTİMİ', 'SPOR', 'GÖRSEL SANAT', 'MÜZİK', 'REHBERLİK', 'RESİM'];
const TARCOG_NAMES = ['TARİH', 'COĞRAFYA', 'T.C. İNKILAP TARİHİ VE ATATÜRKÇÜLÜK', 'ÇAĞDAŞ TÜRK VE DÜNYA TARİHİ', 'TÜRK KÜLTÜR VE MEDENİYET TARİHİ'];
const TARCOG_CODES = ['TAR', 'SEÇTAR', 'SÇTAR', 'COĞ', 'SEÇCOĞ', 'SÇCOĞ', 'İNKTAR', 'TCİTA', 'TCİTAA', 'ÇTDT', 'ÇAĞTAR'];
const FELDIN_NAMES = ['FELSEFE', 'DİN KÜLTÜRÜ VE AHLAK BİLGİSİ', 'MANTIK', 'PSİKOLOJİ', 'SOSYOLOJİ', 'TEMEL DİNİ BİLGİLER', 'KUR\'AN-I KERİM', 'PEYGAMBERİMİZİN HAYATI'];
const FELDIN_CODES = ['FEL', 'SEÇFEL', 'SÇFEL', 'DİNKÜL', 'DKAB', 'MANTIK', 'MAN', 'PSİ', 'PSK', 'SOS', 'TDB', 'KUR', 'PEYHAY'];

/** Ders kodu ve adına göre temel kategori. Kategorisiz seçmeliler `SECMELI` döner. */
export function classifyLesson(code: string, name: string): Category {
  const C = trUpper(code).replace(/\s+/g, '');
  const N = trUpper(name).replace(/\s+/g, ' ').trim();
  const N2 = N.replace(/^SEÇMELİ\s+/, '');
  const base = C.replace(/\d+$/, '');

  for (const [k, w] of SCI_NAME) if (N.includes(w)) return k;
  if (!N) for (const [k, re] of SCI_CODE) if (re.test(C)) return k;

  if (BGMR_WORDS.some((w) => N.includes(w)) || /^(BEDEN|BES|GÖRMÜZ|GÖRSEL|GÖRS|MÜZ|REH)/.test(C)) return 'BGMR';
  if (LANG_WORDS.some((w) => N.includes(w)) || /^(BYD|İYD|SEÇALM|SEÇİNG|SEÇFRA|İNG|ALM|FRA|ARP)/.test(C)) return 'DIL';
  if (N2.includes('TÜRK DİLİ VE EDEBİYATI') || N2 === 'EDEBİYAT' || N2.includes('DİL VE ANLATIM') || /^(SEÇ|SÇ)?TDE/.test(C)) return 'EDB';
  // Tam ad eşleşmesi: "İSLAM BİLİM TARİHİ", "TÜRK DÜŞÜNCE TARİHİ", "KLASİK AHLAK METİNLERİ" gibi seçmeliler bilerek dışarıda kalır.
  if (TARCOG_NAMES.includes(N2) || N2.startsWith('COĞRAFYA')) return 'TARCOG';
  if (!N && TARCOG_CODES.includes(base)) return 'TARCOG';
  if (FELDIN_NAMES.includes(N2)) return 'FELDIN';
  if (!N && FELDIN_CODES.includes(base)) return 'FELDIN';
  return 'SECMELI';
}

/** Hücrede birden fazla ders olabileceği için kısa etiket üretir. */
export function categoryShort(c: Category): string {
  switch (c) {
    case 'MAT':
      return 'Mat';
    case 'FIZ':
      return 'Fizik';
    case 'KIM':
      return 'Kimya';
    case 'BIY':
      return 'Biyoloji';
    case 'EDB':
      return 'Edebiyat';
    case 'DIL':
      return 'Dil';
    case 'TARCOG':
      return 'Tar/Coğ';
    case 'FELDIN':
      return 'Fel/Din';
    case 'BGMR':
      return 'BGMR';
    default:
      return 'Seçmeli';
  }
}
