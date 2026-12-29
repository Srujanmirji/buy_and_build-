import { useId, useSyncExternalStore } from 'react';

/** public/theme.js saves and applies the choice; this only shows it and asks. */
const CHOICES = [
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['system', 'System'],
] as const;

function subscribe(onChange: () => void) {
  window.addEventListener('bnb:theme-changed', onChange);
  return () => window.removeEventListener('bnb:theme-changed', onChange);
}

const readChoice = () => document.documentElement.dataset.theme;

export function AppearanceControl({ className }: { className?: string }) {
  // Unknown on the server, so nothing is checked until the browser says.
  const current = useSyncExternalStore(subscribe, readChoice, () => undefined);
  // Its own group name: a page can hold more than one of these.
  const name = useId();

  return (
    <fieldset className={`min-w-0 text-xs ${className ?? ''}`}>
      <legend className="font-bold">Appearance</legend>
      <div className="flex flex-wrap gap-x-3">
        {CHOICES.map(([value, label]) => (
          <label
            key={value}
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5"
          >
            <input
              type="radio"
              name={name}
              value={value}
              checked={current === value}
              onChange={() =>
                window.dispatchEvent(new CustomEvent('bnb:theme-choose', { detail: value }))
              }
              className="h-4 w-4 shrink-0 accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
