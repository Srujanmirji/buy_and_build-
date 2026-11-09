import { useEffect, useId, useRef, useState } from 'react';

export type MoreMenuItem =
  | { key: string; label: string; onSelect: () => void; isDanger?: boolean; isDisabled?: boolean }
  | { key: string; label: string; href: string };

const ITEM =
  'flex w-full min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-bold no-underline cursor-pointer hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container disabled:opacity-60 disabled:cursor-not-allowed';

/**
 * The less frequent actions on a card, behind one button. A disclosure, not
 * an ARIA menu: Tab moves through the items as through any list of buttons,
 * Escape closes it and returns to the button, and so does choosing an item.
 */
export function MoreMenu({ label, items }: { label: string; items: MoreMenuItem[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    trigger.current?.focus();
  };

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setIsOpen((open) => !open)}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-outline-variant px-3.5 text-sm font-bold text-on-surface cursor-pointer hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
      >
        {label}
        <span
          aria-hidden="true"
          className={`transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`}
        >
          ▾
        </span>
      </button>
      {isOpen ? (
        <ul
          id={id}
          className="absolute right-0 z-20 mt-1 w-60 space-y-0.5 rounded-xl border border-outline-variant bg-white p-1 shadow-lg"
        >
          {items.map((item) => (
            <li key={item.key}>
              {'href' in item ? (
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={close}
                  className={`${ITEM} text-on-surface`}
                >
                  {item.label}
                </a>
              ) : (
                <button
                  type="button"
                  disabled={item.isDisabled}
                  onClick={() => {
                    close();
                    item.onSelect();
                  }}
                  className={`${ITEM} ${item.isDanger ? 'text-rose-800' : 'text-on-surface'}`}
                >
                  {item.label}
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
