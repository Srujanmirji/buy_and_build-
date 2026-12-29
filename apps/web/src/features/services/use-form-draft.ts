import { useCallback, type FormEvent } from 'react';

/**
 * What is typed in a form, kept for this tab, so a refused save, a new sign-in
 * or going back does not lose it. A chosen file cannot be kept.
 */
export function useFormDraft(key: string) {
  const ref = useCallback(
    (form: HTMLFormElement | null) => {
      if (!form) return;
      let saved: Record<string, unknown> = {};
      try {
        saved = JSON.parse(sessionStorage.getItem(key) ?? '{}') as Record<string, unknown>;
      } catch {
        // No storage, or not ours: start empty.
      }
      // A form folded away is opened, so what was kept is in sight.
      const fold = form.closest('details');
      if (fold && Object.keys(saved).length) fold.open = true;
      for (const [name, value] of Object.entries(saved)) {
        const field = form.elements.namedItem(name);
        if (
          typeof value === 'string' &&
          (field instanceof HTMLTextAreaElement ||
            (field instanceof HTMLInputElement && field.type !== 'file'))
        )
          field.value = value;
      }
    },
    [key],
  );
  const onInput = (event: FormEvent<HTMLFormElement>) => {
    const typed = [...new FormData(event.currentTarget)].filter(([, v]) => typeof v === 'string');
    try {
      sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(typed)));
    } catch {
      // Storage is off: the form still holds what was typed while it is open.
    }
  };
  const clear = () => {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Nothing was kept.
    }
  };
  return { ref, onInput, clear };
}
