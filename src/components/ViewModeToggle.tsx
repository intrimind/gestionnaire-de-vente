import { LayoutGrid, List, Rows3 } from 'lucide-react';

export type ViewMode = 'grid' | 'list' | 'compact';

interface ViewModeToggleProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
  modes?: ViewMode[];
}

const META: Record<ViewMode, { label: string; icon: typeof LayoutGrid }> = {
  grid: { label: 'Grille', icon: LayoutGrid },
  list: { label: 'Liste', icon: List },
  compact: { label: 'Compact', icon: Rows3 },
};

export function ViewModeToggle({
  value,
  onChange,
  modes = ['grid', 'list', 'compact'],
}: ViewModeToggleProps) {
  return (
    <div
      className="inline-flex items-center rounded-md border border-line bg-surface p-0.5"
      role="group"
      aria-label="Mode d’affichage"
    >
      {modes.map((mode) => {
        const { label, icon: Icon } = META[mode];
        const active = value === mode;
        return (
          <button
            key={mode}
            type="button"
            onClick={() => onChange(mode)}
            aria-pressed={active}
            title={`Affichage ${label}`}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              active
                ? 'bg-accent text-white'
                : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
