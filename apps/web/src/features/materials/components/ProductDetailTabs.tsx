import { type KeyboardEvent, type ReactNode, useId, useState } from 'react';

export interface ProductDetailTab {
  id: string;
  label: string;
  content: ReactNode;
}

interface ProductDetailTabsProps {
  tabs: ProductDetailTab[];
}

/**
 * Description, Key Specifications, Key Features, Dimensions, Applications:
 * one panel at a time, as GoBuildMart lays out a product.
 *
 * Every panel stays in the page, the hidden ones with `hidden`, so search
 * engines and the browser's find still reach the specifications. Arrow keys
 * move between tabs, as a tab list should.
 */
export function ProductDetailTabs({ tabs }: ProductDetailTabsProps) {
  const prefix = useId();
  const [activeId, setActiveId] = useState(tabs[0]?.id ?? '');
  const active = tabs.some((tab) => tab.id === activeId) ? activeId : (tabs[0]?.id ?? '');

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = tabs[(index + step + tabs.length) % tabs.length];
    if (!next) return;
    setActiveId(next.id);
    document.getElementById(`${prefix}-tab-${next.id}`)?.focus();
  };

  return (
    <div className="mt-8" data-testid="product-detail-tabs">
      <div
        role="tablist"
        aria-label="Product details"
        className="flex gap-6 overflow-x-auto border-b border-outline-variant text-sm font-bold text-on-surface-variant"
      >
        {tabs.map((tab, index) => {
          const isActive = tab.id === active;
          return (
            <button
              key={tab.id}
              id={`${prefix}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`${prefix}-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => setActiveId(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={`min-h-11 shrink-0 border-b-2 px-1 pb-3 transition-colors hover:text-primary ${
                isActive ? 'border-[var(--color-accent)] text-brand-ink' : 'border-transparent'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={`${prefix}-panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`${prefix}-tab-${tab.id}`}
          hidden={tab.id !== active}
          className="mt-6 rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 sm:p-6"
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
