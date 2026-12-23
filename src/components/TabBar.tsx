import { CalendarRange, ClipboardList, FileText, SlidersHorizontal } from 'lucide-react';

export type TabId = 'plan' | 'results' | 'activity' | 'programs';

interface TabBarProps {
  active: TabId;
  onChange: (tab: TabId) => void;
  resultCount?: number;
  memberCount?: number;
  classCount?: number;
}

const TABS: { id: TabId; label: string; Icon: typeof SlidersHorizontal }[] = [
  { id: 'plan', label: 'Planla', Icon: SlidersHorizontal },
  { id: 'results', label: 'Sonuçlar', Icon: CalendarRange },
  { id: 'activity', label: 'Faaliyet', Icon: ClipboardList },
  { id: 'programs', label: 'Programlar', Icon: FileText },
];

export function TabBar({ active, onChange, resultCount, memberCount, classCount }: TabBarProps) {
  return (
    <nav
      className="tab-bar-blur fixed inset-x-0 bottom-0 z-30"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Ana sekmeler"
    >
      <div className="mx-auto grid max-w-xl grid-cols-4">
        {TABS.map(({ id, label, Icon }) => {
          const isActive = active === id;
          const badge =
            id === 'results' && resultCount && resultCount > 0
              ? resultCount
              : id === 'activity' && memberCount && memberCount > 0
                ? memberCount
                : id === 'programs' && classCount && classCount > 0
                  ? classCount
                  : 0;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2 transition-colors ${
                isActive ? 'text-accent' : 'text-label2'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <div className="relative">
                <Icon size={21} strokeWidth={1.75} />
                {badge > 0 && (
                  <span className="tnum absolute -right-2.5 -top-1 min-w-[16px] rounded-full bg-fill px-1 text-center text-[10px] font-semibold leading-4 text-label2">
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium leading-tight">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
