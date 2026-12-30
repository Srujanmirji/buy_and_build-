import { useCallback, type FormEvent } from 'react';

/**
 * What is typed in a form, kept for this tab, so a refused save, a new sign-in
 * or going back does not lose it. A chosen file cannot be kept.
 */
function readDraft(key: string): Record<string, unknown> {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? '{}') as Record<string, unknown>;
  } catch {
    // No storage, or not ours: start empty.
    return {};
  }
}

export function useFormDraft(key: string) {
  const ref = useCallback(
    (form: HTMLFormElement | null) => {
      if (!form) return;
      const saved = readDraft(key);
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
    // Added to what is kept: a field not on screen just now keeps its text.
    const kept = new Map(Object.entries(readDraft(key)));
    for (const field of event.currentTarget.elements) {
      const isText =
        field instanceof HTMLTextAreaElement ||
        (field instanceof HTMLInputElement && field.type !== 'file');
      if (!isText || !field.name) continue;
      // Left as the page filled it: nothing to keep, so it follows the page next time.
      if (field.value === field.defaultValue) kept.delete(field.name);
      else kept.set(field.name, field.value);
    }
    try {
      sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(kept)));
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
