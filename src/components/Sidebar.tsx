import {
  CalendarRange,
  ClipboardList,
  FileText,
  Moon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import type { ClubProfile } from '../lib/types';
import type { TabId } from './TabBar';

export type AppTheme = 'dark' | 'light';

interface SidebarProps {
  active: TabId;
  onChange: (tab: TabId) => void;
  profiles: ClubProfile[];
  activeProfile: ClubProfile;
  onSelectProfile: (id: string) => void;
  theme: AppTheme;
  onToggleTheme: () => void;
}

const NAV_ITEMS: { id: TabId; label: string; Icon: typeof SlidersHorizontal }[] = [
  { id: 'plan', label: 'Planla', Icon: SlidersHorizontal },
  { id: 'results', label: 'Sonuçlar', Icon: CalendarRange },
  { id: 'activity', label: 'Faaliyet', Icon: ClipboardList },
  { id: 'programs', label: 'Programlar', Icon: FileText },
];

export function Sidebar({
  active,
  onChange,
  profiles,
  activeProfile,
  onSelectProfile,
  theme,
  onToggleTheme,
}: SidebarProps) {
  return (
    <aside
      className="sidebar-surface sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col justify-between px-3 py-5 md:flex"
      aria-label="Ana gezinme"
    >
      <div>
        {/* Sade uygulama başlığı */}
        <div className="px-3 pb-6">
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-label3">
            AAAL
          </div>
          <div className="mt-0.5 text-[17px] font-semibold tracking-[-0.02em] text-label">
            Toplantı Ayarlayıcı
          </div>
        </div>

        {/* 4 temiz sekme satırı (kalabalık sayaç kutusu yok) */}
        <nav className="space-y-1">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = active === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChange(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`press-scale flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 text-[14px] font-medium ${
                  isActive
                    ? 'bg-hover text-label'
                    : 'text-label2 hover:bg-hover/60 hover:text-label'
                }`}
              >
                <Icon
                  size={18}
                  strokeWidth={1.75}
                  className={isActive ? 'text-accent' : 'text-label3'}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Alt bölüm: aktif kulüp profil seçici ve Tema geçişi */}
      <div className="hairline-t space-y-2.5 pt-4">
        <div className="px-1">
          <label
            htmlFor="sidebar-profile-select"
            className="mb-1 block px-2 text-[11px] font-medium uppercase tracking-[0.06em] text-label3"
          >
            Kulüp Profili
          </label>
          <select
            id="sidebar-profile-select"
            value={activeProfile.id}
            onChange={(e) => onSelectProfile(e.target.value)}
            className="tap-motion w-full cursor-pointer rounded-xl bg-fill px-3 py-2 text-[13px] font-medium text-label focus:outline-none"
            style={{ border: '1px solid var(--sep)' }}
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="press-scale flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 text-[13px] font-medium text-label2 hover:bg-hover hover:text-label"
        >
          <span>{theme === 'dark' ? 'Koyu Görünüm' : 'Açık Görünüm'}</span>
          {theme === 'dark' ? (
            <Moon size={16} strokeWidth={1.75} className="text-label2" />
          ) : (
            <Sun size={16} strokeWidth={1.75} className="text-label2" />
          )}
        </button>
      </div>
    </aside>
  );
}
