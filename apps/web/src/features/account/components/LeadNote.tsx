import { useId, useState } from 'react';

const MAX_NOTE = 500;

/**
 * The owner's own note on one lead ("call after 6pm"). Shown when there is
 * one; written in place. The buyer never sees it.
 */
export function LeadNote({
  note,
  onSave,
}: {
  note: string | null;
  onSave: (note: string) => Promise<void>;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (draft === null) return;
    setIsSaving(true);
    setError('');
    try {
      await onSave(draft);
      setDraft(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the note.');
    } finally {
      setIsSaving(false);
    }
  };

  const button =
    'min-h-[44px] rounded-xl border border-outline-variant px-3 text-xs font-bold text-on-surface cursor-pointer hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container disabled:opacity-60';

  if (draft === null) {
    return (
      <div className="basis-full flex flex-wrap items-center gap-2">
        {note ? (
          <p className="min-w-0 flex-1 text-xs text-on-surface whitespace-pre-line">{note}</p>
        ) : null}
        <button type="button" className={button} onClick={() => setDraft(note ?? '')}>
          {note ? 'Edit note' : 'Add note'}
        </button>
      </div>
    );
  }

  return (
    <div className="basis-full space-y-2">
      <label htmlFor={id} className="block text-xs font-bold text-on-surface-variant">
        Note <span className="font-normal">(only you see it)</span>
      </label>
      <textarea
        id={id}
        value={draft}
        maxLength={MAX_NOTE}
        rows={2}
        onChange={(event) => setDraft(event.target.value)}
        className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={button} onClick={() => void save()} disabled={isSaving}>
          {isSaving ? 'Saving…' : 'Save note'}
        </button>
        <button
          type="button"
          className={button}
          onClick={() => {
            setDraft(null);
            setError('');
          }}
          disabled={isSaving}
        >
          Cancel
        </button>
        <span className="text-xs text-on-surface-variant tabular-nums">
          {draft.length}/{MAX_NOTE}
        </span>
      </div>
      {error ? (
        <p role="alert" className="text-xs font-bold text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
