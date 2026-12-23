import { CalendarRange, ClipboardList, FileText, SlidersHorizontal } from 'lucide-react';

export type TabId = 'plan' | 'results' | 'activity' | 'programs';

interface TabBarProps {
  active: TabId;
  onChange: (tab: TabId) => void;
}

const TABS: { id: TabId; label: string; Icon: typeof SlidersHorizontal }[] = [
  { id: 'plan', label: 'Planla', Icon: SlidersHorizontal },
  { id: 'results', label: 'Sonuçlar', Icon: CalendarRange },
  { id: 'activity', label: 'Faaliyet', Icon: ClipboardList },
  { id: 'programs', label: 'Programlar', Icon: FileText },
];

/**
 * Yalnızca telefon (< 768px) ekranlarında görünen sade, yarı saydam iOS Tab Bar.
 * Kalabalık gri sayı kutuları kaldırılmıştır; dokunma hedefleri >= 44px'dir.
 */
export function TabBar({ active, onChange }: TabBarProps) {
  return (
    <nav
      className="tab-bar-blur fixed inset-x-0 bottom-0 z-30 md:hidden"
      aria-label="Ana sekmeler"
    >
      <div className="mx-auto grid max-w-xl grid-cols-4">
        {TABS.map(({ id, label, Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              className={`press-scale flex min-h-[54px] flex-col items-center justify-center gap-1 pt-1.5 ${
                isActive ? 'text-accent' : 'text-label2'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon size={21} strokeWidth={isActive ? 2 : 1.75} />
              <span className="text-[10.5px] font-medium leading-none tracking-[-0.01em]">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
