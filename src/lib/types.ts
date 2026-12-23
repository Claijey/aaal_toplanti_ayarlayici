// Ortak veri tipleri — parser, analiz, optimizer ve arayüz bu dosyayı paylaşır.

/** pdf.js metin öğesinin sadeleştirilmiş hali (PDF kullanıcı koordinatları, y yukarı doğru artar). */
export interface RawItem {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Ders kategorileri. MAT/FIZ/KIM/BIY: fen-matematik; SECMELI: kategorisiz seçmeli ders. */
export type Category =
  | 'MAT'
  | 'FIZ'
  | 'KIM'
  | 'BIY'
  | 'EDB'
  | 'DIL'
  | 'TARCOG'
  | 'FELDIN'
  | 'BGMR'
  | 'SECMELI';

/** Öğretmen ana branşı (gizli ders tespiti yalnızca bu dört branş için yapılır). */
export type Sci = 'MAT' | 'FIZ' | 'KIM' | 'BIY';

export interface Period {
  index: number; // 1 tabanlı ders numarası
  start: string; // "08:00"
  end: string; // "08:40"
}

export interface CellEntry {
  code: string;
  teacher: string; // öğretmen kısaltması (ör. "A.YLM")
}

export interface Lesson {
  no: number;
  code: string;
  name: string;
  hours: number;
  room: string;
  teachers: string[]; // tam adlar
}

export interface ClassSchedule {
  name: string; // "11A"
  grade: number; // 11
  classTeacher: string;
  schoolName?: string; // PDF başlığından okunan okul adı
  totalHours: number;
  date: string; // "21/12/2026"
  periods: Period[];
  days: string[]; // ["Pazartesi", ...]
  /** grid[gün][dersIndex] -> hücredeki ders(ler); boş hücre = [] */
  grid: CellEntry[][][];
  lessons: Lesson[];
  sourceFile: string;
  page: number;
}

/** Analiz sonrası hücre bilgisi. */
export interface CellInfo extends CellEntry {
  lessonName: string;
  teacherName: string;
  category: Category;
  isHiddenBranch: boolean;
  effectiveBranch: Sci | null;
}

export interface TeacherInfo {
  abbr: string;
  fullName: string;
  counts: Record<Sci, number>;
  detected: Sci | null;
  manual: Sci | 'NONE' | null;
  effective: Sci | null;
  classes: string[];
  codes: string[];
}

export interface HiddenRecord {
  className: string;
  code: string;
  lessonName: string;
  teacher: string;
  teacherName: string;
  branch: Sci;
  hours: number;
}

export interface Analysis {
  teachers: Record<string, TeacherInfo>;
  /** cells[sınıf][gün][ders] */
  cells: Record<string, CellInfo[][][]>;
  hidden: HiddenRecord[];
}

// ---------------- Kulüp profili / optimizer ----------------

export type ProtectKey = Category | 'HIDDEN';

export type ModeKey = 'blok' | 'sabah' | 'ogleden_sonra' | 'kayan' | 'bolunmus' | 'ogle';

export type CriterionKey = 'hacim' | 'ortalama' | 'kapsam' | 'zorunlu' | 'olu_saat' | 'izin';

export interface Participant {
  className: string;
  members: number;
  mandatory: boolean;
}

export interface ClubMember {
  id: string;
  fullName: string;
  studentNo: string;
  className: string;
}

export interface ActivityReportMeta {
  schoolName: string;
  topic: string;
  date: string;
  advisorName: string;
  advisorTitle?: string;
  principalName: string;
  principalTitle: string;
  includeBlockedColumn: boolean;
  dateInHeader?: boolean;
}

export interface ClubProfile {
  id: string;
  name: string;
  participants: Participant[];
  members: ClubMember[];
  autoSyncRoster?: boolean;
  selectedPlanKey?: string;
  reportMeta: ActivityReportMeta;
  protect: ProtectKey[];
  modes: ModeKey[];
  slidingMin: number;
  slidingMax: number;
  criteria: CriterionKey[];
  mandatoryMinN: number;
  deadHourMin: number;
  days: number[]; // 0=Pazartesi
}

export interface PeriodDetail {
  period: Period;
  attendees: number;
  attending: { className: string; members: number; code: string; label: string; easy: boolean }[];
  blocked: { className: string; members: number; code: string; label: string; hidden: boolean }[];
}

export interface Candidate {
  key: string;
  day: number;
  dayName: string;
  sessions: number[][]; // [[1,2,3,4],[7,8]]
  periods: number[];
  modes: ModeKey[];
  details: PeriodDetail[];
  volume: number;
  average: number;
  minAttendance: number;
  coveredClasses: number;
  totalClasses: number;
  mandatoryOk: boolean;
  mandatoryMinAttended: number;
  easeRatio: number;
  violations: CriterionKey[];
  score: number;
}

export interface OptimizeResult {
  candidates: Candidate[];
  relaxed: boolean;
  totalMembers: number;
  lunch: { start: string; end: string; afterPeriod: number } | null;
  evaluated: number;
}
