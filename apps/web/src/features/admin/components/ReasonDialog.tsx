import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Button } from '@buybuild/ui/Button';
import { Modal } from '@buybuild/ui/Modal';

interface ReasonDialogProps {
  isOpen: boolean;
  title: string;
  /** Who reads the reason and what happens next, in plain words. */
  description: string;
  confirmLabel: string;
  /** What the API accepts. */
  minLength: number;
  maxLength: number;
  /** Common reasons, offered as a start the reviewer can still edit. */
  presets?: readonly string[];
  /** Says who reads it, when that is not the poster. */
  reasonLabel?: string;
  /** Saves the decision. A thrown error is shown in the dialog and the dialog stays open. */
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}

/**
 * Asks staff for the reason behind a decision, which the poster usually reads. It replaces
 * `window.prompt`: the reason is required, its limits are said and enforced, a
 * refusal is announced, and focus goes back to the button that opened it.
 */
export function ReasonDialog(props: ReasonDialogProps) {
  const { isOpen, onClose } = props;
  const opener = useRef<HTMLElement | null>(null);
  const reasonField = useRef<HTMLTextAreaElement>(null);

  // The control that was focused when the dialog opened gets focus back. The reason is
  // focused here, not by `autoFocus`, which runs first and would be taken for the opener.
  useEffect(() => {
    if (!isOpen) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    reasonField.current?.focus();
    return () => {
      const target = opener.current;
      requestAnimationFrame(() => target?.focus());
    };
  }, [isOpen]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={props.title}>
      {/* Mounted only while open, so every opening starts with an empty reason. */}
      <ReasonForm {...props} fieldRef={reasonField} />
    </Modal>
  );
}

function ReasonForm({
  description,
  confirmLabel,
  minLength,
  maxLength,
  presets = [],
  reasonLabel = 'Reason the poster will see',
  onConfirm,
  onClose,
  fieldRef,
}: ReasonDialogProps & { fieldRef: RefObject<HTMLTextAreaElement | null> }) {
  const baseId = useId();
  const reasonId = `${baseId}-reason`;
  const hintId = `${baseId}-hint`;
  const errorId = `${baseId}-error`;
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const trimmed = reason.trim();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (trimmed.length < minLength) {
      setError(`Write at least ${minLength} characters.`);
      return;
    }
    setIsBusy(true);
    setError('');
    try {
      await onConfirm(trimmed);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this decision.');
      setIsBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-3" noValidate>
      <p>{description}</p>

      {presets.length > 0 && (
        <div role="group" aria-label="Common reasons" className="flex flex-wrap gap-2">
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setReason(preset);
                setError('');
              }}
              className="min-h-11 rounded-xl border border-slate-300 px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
            >
              {preset}
            </button>
          ))}
        </div>
      )}

      <label htmlFor={reasonId} className="block text-sm font-bold text-slate-800">
        {reasonLabel}
      </label>
      <textarea
        ref={fieldRef}
        id={reasonId}
        value={reason}
        onChange={(event) => {
          setReason(event.target.value);
          setError('');
        }}
        maxLength={maxLength}
        required
        aria-required="true"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        className="w-full min-h-28 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
      />
      <p id={hintId} className="text-xs text-slate-600">
        {minLength} to {maxLength} characters. {trimmed.length} written.
      </p>
      {error && (
        <p id={errorId} role="alert" className="text-sm font-bold text-rose-800">
          {error}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" disabled={isBusy} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isBusy} className="font-black bg-rose-700 text-white hover:bg-rose-800">
          {confirmLabel}
        </Button>
      </div>
    </form>
  );
}
