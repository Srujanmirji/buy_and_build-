import type { HTMLAttributes } from 'react';

export interface TabItem {
  id: string;
  label: string;
  disabled?: boolean;
}

export interface TabsProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  tabs: TabItem[];
  activeTabId: string;
  onChange: (tabId: string) => void;
}

export function Tabs({ tabs, activeTabId, onChange, className = '', ...props }: TabsProps) {
  return (
    <div
      role="tablist"
      className={`border-b border-outline-variant flex gap-6 overflow-x-auto ${className}`}
      {...props}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTabId;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            disabled={tab.disabled}
            onClick={() => !tab.disabled && onChange(tab.id)}
            className={`pb-2.5 min-h-[44px] px-1 font-semibold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container focus-visible:ring-offset-2 ${
              isActive
                ? 'border-b-2 border-primary-container text-primary-container'
                : 'text-on-surface-variant hover:text-on-surface'
            } ${tab.disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
