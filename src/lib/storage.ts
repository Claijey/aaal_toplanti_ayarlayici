import { createProfile, createReportMeta } from './constants';
import type { ActivityReportMeta, ClassSchedule, ClubMember, ClubProfile, Sci } from './types';

const STORAGE_KEY = 'aaal_toplanti_ayarlayici_v1';

export interface AppStateData {
  classes: ClassSchedule[];
  overrides: Record<string, Sci | 'NONE'>;
  profiles: ClubProfile[];
  activeProfileId: string;
}

export function defaultState(): AppStateData {
  const first = createProfile('Genel Kulüp', 'default');
  return {
    classes: [],
    overrides: {},
    profiles: [first],
    activeProfileId: first.id,
  };
}

export function migrateProfile(raw: Partial<ClubProfile>): ClubProfile {
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Kulüp';
  const base = createProfile(name, typeof raw.id === 'string' && raw.id ? raw.id : undefined);
  const members: ClubMember[] = Array.isArray(raw.members)
    ? raw.members
        .filter((m) => m && typeof m.fullName === 'string' && typeof m.className === 'string')
        .map((m, idx) => ({
          id: typeof m.id === 'string' && m.id ? m.id : `m_${idx}_${Date.now()}`,
          fullName: m.fullName,
          studentNo: typeof m.studentNo === 'string' ? m.studentNo : String(m.studentNo ?? ''),
          className: m.className,
        }))
    : [];
  const metaBase = createReportMeta(name);
  const rawMeta = (raw.reportMeta ?? {}) as Partial<ActivityReportMeta>;
  const reportMeta: ActivityReportMeta = {
    schoolName: typeof rawMeta.schoolName === 'string' ? rawMeta.schoolName : metaBase.schoolName,
    topic: typeof rawMeta.topic === 'string' ? rawMeta.topic : metaBase.topic,
    date: typeof rawMeta.date === 'string' ? rawMeta.date : metaBase.date,
    advisorName: typeof rawMeta.advisorName === 'string' ? rawMeta.advisorName : metaBase.advisorName,
    advisorTitle:
      typeof rawMeta.advisorTitle === 'string' && rawMeta.advisorTitle.trim()
        ? rawMeta.advisorTitle
        : metaBase.advisorTitle,
    principalName: typeof rawMeta.principalName === 'string' ? rawMeta.principalName : metaBase.principalName,
    principalTitle:
      typeof rawMeta.principalTitle === 'string' && rawMeta.principalTitle.trim()
        ? rawMeta.principalTitle
        : metaBase.principalTitle,
    includeBlockedColumn:
      typeof rawMeta.includeBlockedColumn === 'boolean'
        ? rawMeta.includeBlockedColumn
        : metaBase.includeBlockedColumn,
    dateInHeader:
      typeof rawMeta.dateInHeader === 'boolean' ? rawMeta.dateInHeader : false,
  };
  return {
    ...base,
    ...raw,
    name,
    participants: Array.isArray(raw.participants) ? raw.participants : [],
    members,
    autoSyncRoster: typeof raw.autoSyncRoster === 'boolean' ? raw.autoSyncRoster : false,
    selectedPlanKey: typeof raw.selectedPlanKey === 'string' ? raw.selectedPlanKey : undefined,
    reportMeta,
  };
}

export function loadState(): AppStateData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<AppStateData>;
    const classes = Array.isArray(parsed.classes) ? parsed.classes : [];
    const overrides =
      parsed.overrides && typeof parsed.overrides === 'object' && !Array.isArray(parsed.overrides)
        ? parsed.overrides
        : {};
    const profiles =
      Array.isArray(parsed.profiles) && parsed.profiles.length > 0
        ? parsed.profiles.map((p) => migrateProfile(p ?? {}))
        : [createProfile('Genel Kulüp', 'default')];
    const activeProfileId = profiles.some((p) => p.id === parsed.activeProfileId)
      ? parsed.activeProfileId!
      : profiles[0].id;
    return { classes, overrides, profiles, activeProfileId };
  } catch {
    return defaultState();
  }
}

export function saveState(state: AppStateData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function sortClasses(classes: ClassSchedule[]): ClassSchedule[] {
  return [...classes].sort(
    (a, b) => a.grade - b.grade || a.name.localeCompare(b.name, 'tr', { numeric: true }),
  );
}
