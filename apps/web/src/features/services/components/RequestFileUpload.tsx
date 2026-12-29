import { useEffect, useRef, useState } from 'react';
import type { ServiceRequest } from '@buybuild/contracts/types';
import { ApiError } from '../../../shared/api/problem';
import { fieldClass } from '../services.api';
import { holdsNewFile, sendRequestFile, settleRequestFile } from '../request-file';
import { CancelUpload } from './CancelUpload';

type Unsent = { file: File; known: string[] };

const SAID = {
  sent: 'It was already sent.',
  cancelled: 'Upload cancelled.',
  unknown: 'Check whether it was sent before you try again.',
};

/** Adds a file to an open request: it can be cancelled on the way, and sent again. */
export function RequestFileUpload({
  request,
  onStored,
}: {
  request: ServiceRequest;
  /** The request holds a new file: read the list again. */
  onStored: () => Promise<unknown>;
}) {
  const [message, setMessage] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'checking'>('idle');
  const [unsent, setUnsent] = useState<Unsent | null>(null);
  const sending = useRef<AbortController | null>(null);
  // The buttons go away when pressed, so focus moves to what happened.
  const said = useRef<HTMLSpanElement>(null);
  const focusSaid = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!focusSaid.current || state !== 'idle') return;
    focusSaid.current = false;
    // Sent at the second try: nothing is said, so the file box takes focus back.
    (said.current ?? input.current)?.focus();
  }, [state]);

  const send = async (file: File, known = request.attachments.map((a) => a.id)) => {
    const controller = new AbortController();
    sending.current = controller;
    setMessage('');
    setUnsent(null);
    setState('sending');
    try {
      await sendRequestFile(request.id, file, controller.signal);
      await onStored();
    } catch (cause) {
      if (controller.signal.aborted) {
        focusSaid.current = true;
        setState('checking');
        const outcome = await settleRequestFile(request.id, known);
        setMessage(SAID[outcome]);
        if (outcome === 'sent') await onStored().catch(() => undefined);
        else setUnsent({ file, known });
      } else {
        setMessage(cause instanceof Error ? cause.message : 'Upload failed.');
        // The same file again gets the same answer when it is the file that was refused.
        if (!(cause instanceof ApiError && [400, 413, 415].includes(cause.status))) {
          setUnsent({ file, known });
        }
      }
    } finally {
      setState('idle');
    }
  };

  /** A file whose answer was lost may be stored: ask before sending a second copy. */
  const sendAgain = async ({ file, known }: Unsent) => {
    focusSaid.current = true;
    setState('checking');
    const isStored = await holdsNewFile(request.id, known).catch(() => null);
    if (isStored === false) return send(file, known);
    setMessage(SAID[isStored ? 'sent' : 'unknown']);
    if (isStored) {
      setUnsent(null);
      await onStored().catch(() => undefined);
    }
    setState('idle');
  };

  const errorId = `attachment-${request.id}`;
  return (
    <div className="text-sm">
      <label className="block">
        Attach a brief/photo (up to five files, 8 MB each)
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className={fieldClass}
          disabled={state !== 'idle'}
          aria-describedby={message ? errorId : undefined}
          onChange={(e) => {
            const file = e.target.files?.[0];
            // Emptied, so the same file can be chosen again.
            e.target.value = '';
            if (file) void send(file);
          }}
        />
      </label>
      {state !== 'idle' ? (
        <span role="status">{state === 'sending' ? 'Uploading…' : 'Checking what was sent…'}</span>
      ) : null}
      {state === 'sending' ? <CancelUpload onCancel={() => sending.current?.abort()} /> : null}
      {message ? (
        <span ref={said} tabIndex={-1} role="alert" id={errorId} className="block">
          {message}
        </span>
      ) : null}
      {unsent && state === 'idle' ? (
        <button
          type="button"
          onClick={() => void sendAgain(unsent)}
          className="min-h-11 font-bold text-primary underline"
        >
          Try the file again
        </button>
      ) : null}
    </div>
  );
}
