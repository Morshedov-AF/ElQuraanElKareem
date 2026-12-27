import type { ReactNode } from 'react';

export interface SectionTabItem<T extends string> {
  id: T;
  label: string;
}

interface SectionTabsProps<T extends string> {
  /** Prefix for the tab and panel ids. */
  id: string;
  /** Accessible name of the tab list. */
  label: string;
  tabs: readonly SectionTabItem<T>[];
  active: T;
  onChange: (id: T) => void;
}

/** Inner tab bar of a grouped page. It uses the same style as the misc tabs. */
export function SectionTabs<T extends string>({
  id,
  label,
  tabs,
  active,
  onChange,
}: SectionTabsProps<T>): ReactNode {
  return (
    <div className="misc-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${id}-tab-${tab.id}`}
            className={`misc-tab${isActive ? ' is-active' : ''}`}
            aria-selected={isActive}
            aria-controls={`${id}-panel-${tab.id}`}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
