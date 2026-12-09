import React from 'react';
import type { StudioTabId } from '../types/studio';

export interface AppDockEntry {
  id: StudioTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  alertCount?: number;
}

/**
 * Dolny pasek działów — na telefonie jedyne miejsce, w którym przełącza się
 * między studiem, postaciami, miniaturami, brandingiem, pastami i historiami.
 *
 * Bez podpisów: sześć ikon w jednym rzędzie zmieściło się w 44 px wysokości
 * i nie zabiera pionu podglądowi. Nazwy zostają w `aria-label` i `title`,
 * więc czytnik ekranu i długie przytrzymanie dalej je pokazują.
 *
 * Ten sam komponent obsługuje studio i resztę aplikacji — wcześniej studio
 * nie miało żadnej dolnej nawigacji (trzeba było sięgać do ⋮ w prawym górnym
 * rogu), a pozostałe działy miały własny pasek z podpisami.
 */
export const AppDock: React.FC<{
  entries: AppDockEntry[];
  activeId: StudioTabId;
  onSelect: (id: StudioTabId) => void;
}> = ({ entries, activeId, onSelect }) => {
  const columns = entries.length > 0 ? entries.length : 1;
  return (
    <nav
      aria-label="Nawigacja działów"
      className="mobile-app-dock lg:hidden"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {entries.map(({ id, label, icon: Icon, alertCount }) => {
        const active = id === activeId;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            aria-label={label}
            title={label}
            aria-current={active ? 'page' : undefined}
            className={active ? 'is-active' : undefined}
          >
            <span className="relative">
              <Icon className="h-[21px] w-[21px]" />
              {alertCount !== undefined && alertCount > 0 && (
                <span className="absolute -right-2 -top-1.5 rounded-full bg-[#ff3d1f] px-1 text-[9px] font-black leading-tight text-white">
                  {alertCount > 9 ? '9+' : alertCount}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
