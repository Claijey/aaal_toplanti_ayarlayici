// Gizli Ders Motoru: tüm şubeleri birlikte tarar, öğretmen ana branşını bulur ve
// fen/mat öğretmeninin girdiği kategorisiz seçmelileri `isHiddenBranch` olarak işaretler.
import { classifyLesson, SCI_KEYS } from './categories';
import { resolveTeacherName } from './parser';
import type { Analysis, CellInfo, ClassSchedule, HiddenRecord, Sci, TeacherInfo } from './types';

const isSci = (c: string): c is Sci => (SCI_KEYS as string[]).includes(c);

export function analyze(
  classes: ClassSchedule[],
  overrides: Record<string, Sci | 'NONE'> = {},
): Analysis {
  const teachers: Record<string, TeacherInfo> = {};
  const ensure = (abbr: string): TeacherInfo => {
    if (!teachers[abbr]) {
      teachers[abbr] = {
        abbr,
        fullName: '',
        counts: { MAT: 0, FIZ: 0, KIM: 0, BIY: 0 },
        detected: null,
        manual: overrides[abbr] ?? null,
        effective: null,
        classes: [],
        codes: [],
      };
    }
    return teachers[abbr];
  };

  // 1. geçiş: temel kategori + öğretmen branş sayımı
  const base: Record<string, CellInfo[][][]> = {};
  for (const cls of classes) {
    const lessonByCode = new Map(cls.lessons.map((l) => [l.code, l]));
    base[cls.name] = cls.grid.map((day) =>
      day.map((cell) =>
        cell.map((e) => {
          const lesson = lessonByCode.get(e.code);
          const lessonName = lesson?.name ?? '';
          const category = classifyLesson(e.code, lessonName);
          const teacherName = e.teacher ? resolveTeacherName(cls, e.code, e.teacher) : '';
          if (e.teacher) {
            const t = ensure(e.teacher);
            if (!t.fullName && teacherName) t.fullName = teacherName;
            if (!t.classes.includes(cls.name)) t.classes.push(cls.name);
            if (!t.codes.includes(e.code)) t.codes.push(e.code);
            if (isSci(category)) t.counts[category]++;
          }
          return { ...e, lessonName, teacherName, category, isHiddenBranch: false, effectiveBranch: null } as CellInfo;
        }),
      ),
    );
  }

  for (const t of Object.values(teachers)) {
    let best: Sci | null = null;
    for (const k of SCI_KEYS) if (t.counts[k] > 0 && (!best || t.counts[k] > t.counts[best])) best = k;
    t.detected = best;
    t.effective = t.manual === 'NONE' ? null : t.manual ?? best;
    t.classes.sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }));
  }

  // 2. geçiş: gizli branş işaretleme
  const hiddenMap = new Map<string, HiddenRecord>();
  for (const cls of classes) {
    for (const day of base[cls.name]) {
      for (const cell of day) {
        for (const e of cell) {
          if (isSci(e.category)) {
            e.effectiveBranch = e.category;
            continue;
          }
          const t = e.teacher ? teachers[e.teacher] : undefined;
          if (e.category === 'SECMELI' && t?.effective) {
            e.isHiddenBranch = true;
            e.effectiveBranch = t.effective;
            const key = `${cls.name}|${e.code}|${e.teacher}`;
            const rec = hiddenMap.get(key);
            if (rec) rec.hours++;
            else
              hiddenMap.set(key, {
                className: cls.name,
                code: e.code,
                lessonName: e.lessonName,
                teacher: e.teacher,
                teacherName: t.fullName,
                branch: t.effective,
                hours: 1,
              });
          }
        }
      }
    }
  }

  const hidden = [...hiddenMap.values()].sort(
    (a, b) => a.className.localeCompare(b.className, 'tr', { numeric: true }) || a.code.localeCompare(b.code, 'tr'),
  );
  return { teachers, cells: base, hidden };
}
