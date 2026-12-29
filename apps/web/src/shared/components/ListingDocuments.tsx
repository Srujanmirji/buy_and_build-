import { useEffect, useRef, useState } from 'react';
import type { ListingDocument } from '@buybuild/contracts/types';
import {
  fetchMyListingDocuments,
  listingDocumentUrl,
  uploadListingDocument,
} from '../api/listings.api';

/**
 * Proof of ownership, uploaded by the person selling.
 *
 * This is what the verified badge is made of. The server will not grant the
 * badge to a listing with nothing on file, so what is uploaded here is the
 * only thing that can earn it — and nobody but the poster and a reviewer can
 * open it.
 */
const KINDS = [
  {
    kind: 'ownership_proof',
    label: 'Proof of ownership',
    hint: 'Sale deed, khata certificate or property tax receipt.',
  },
  {
    kind: 'agent_authorization',
    label: 'Authorisation letter',
    hint: 'Only if you are listing on an owner’s behalf.',
  },
] as const;

const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';
const MAX_BYTES = 8 * 1024 * 1024;
/** How long to wait before asking again whether a cancelled upload arrived. */
const SETTLE_MS = 2000;

export function ListingDocuments({ listingId }: { listingId: string }) {
  const [documents, setDocuments] = useState<ListingDocument[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;

    fetchMyListingDocuments(listingId)
      .then((rows) => isCurrent && setDocuments(rows))
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        setDocuments([]);
        setError(cause instanceof Error ? cause.message : 'Could not load your documents.');
      });

    return () => {
      isCurrent = false;
    };
  }, [listingId]);

  return (
    <div className="space-y-3">
      <div>
        <p className="text-xs font-black text-slate-700">Verification documents</p>
        <p className="text-[11px] text-slate-500 font-semibold">
          Only you and our review team can open these. A listing with proof on file can earn the
          Verified badge.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-xs font-bold text-rose-900">
          {error}
        </p>
      )}

      <ul className="space-y-2">
        {KINDS.map(({ kind, label, hint }) => (
          <DocumentRow
            key={kind}
            listingId={listingId}
            kind={kind}
            label={label}
            hint={hint}
            existing={documents?.find((row) => row.kind === kind)}
            onStored={(saved) =>
              setDocuments((current) => [
                saved,
                ...(current ?? []).filter((row) => row.kind !== kind),
              ])
            }
          />
        ))}
      </ul>
    </div>
  );
}

function DocumentRow({
  listingId,
  kind,
  label,
  hint,
  existing,
  onStored,
}: {
  listingId: string;
  kind: string;
  label: string;
  hint: string;
  existing: ListingDocument | undefined;
  onStored: (saved: ListingDocument) => void;
}) {
  const [isBusy, setIsBusy] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [note, setNote] = useState('');
  /** The file of a failed send, so it can be sent again without picking it. */
  const [failed, setFailed] = useState<File | null>(null);
  const sending = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // "Cancel upload" and "Try again" go away when pressed: focus returns to the file input.
  const refocus = useRef(false);
  useEffect(() => {
    if (isBusy || !refocus.current) return;
    refocus.current = false;
    if (window.document.activeElement === window.document.body) input.current?.focus();
  }, [isBusy]);
  const inputId = `${kind}-${listingId}`;

  /** Cancelling only stops the browser waiting: the file may be stored already, so the list is asked. */
  async function settle() {
    const stored = async () =>
      (await fetchMyListingDocuments(listingId)).find((row) => row.kind === kind);
    const isNew = (row: ListingDocument | undefined) =>
      row !== undefined && row.uploadedAt !== existing?.uploadedAt;
    try {
      let row = await stored();
      if (!isNew(row)) {
        await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
        row = await stored();
      }
      if (row && isNew(row)) {
        onStored(row);
        setNote('It was already sent.');
      } else setNote('Upload cancelled.');
    } catch {
      setNote('Check whether it was sent before you try again.');
    }
  }

  async function upload(file: File) {
    setFailed(null);
    if (file.size > MAX_BYTES) {
      setNote('That file is over 8MB. Send a smaller scan or photo.');
      return;
    }

    const controller = new AbortController();
    sending.current = controller;
    setIsBusy(true);
    setIsSending(true);
    setNote('');
    try {
      onStored(await uploadListingDocument(listingId, kind, file, controller.signal));
    } catch (cause: unknown) {
      if (controller.signal.aborted) {
        refocus.current = true;
        setIsSending(false);
        await settle();
      } else {
        setNote(cause instanceof Error ? cause.message : 'Could not upload that file.');
        setFailed(file);
      }
    } finally {
      setIsBusy(false);
      setIsSending(false);
    }
  }

  return (
    <li className="rounded-xl border border-slate-200 p-3">
      <label htmlFor={inputId} className="text-xs font-black text-slate-800">
        {label}
      </label>
      <p className="text-[11px] text-slate-500 font-semibold mt-0.5">{hint}</p>

      {existing && (
        <p className="text-[11px] font-bold text-emerald-900 mt-1.5">
          On file:{' '}
          <a
            className="underline"
            href={listingDocumentUrl(existing.id)}
            target="_blank"
            rel="noreferrer"
          >
            {existing.fileName}
          </a>{' '}
          · uploaded {new Date(existing.uploadedAt).toLocaleDateString('en-IN')}
        </p>
      )}

      <input
        id={inputId}
        ref={input}
        type="file"
        accept={ACCEPT}
        disabled={isBusy}
        aria-describedby={note ? `${inputId}-note` : undefined}
        className="mt-2 block w-full text-[11px] font-semibold text-slate-600 file:mr-3 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-black file:text-slate-700 hover:file:bg-slate-200"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
          event.target.value = '';
        }}
      />

      {isBusy && (
        <p role="status" className="text-[11px] font-bold text-slate-600 mt-1">
          {isSending ? 'Uploading…' : 'Checking whether it was sent…'}
        </p>
      )}
      {isSending && (
        <button
          type="button"
          onClick={() => sending.current?.abort()}
          className="min-h-[44px] text-[11px] font-bold text-slate-700 underline"
        >
          Cancel upload
        </button>
      )}

      {note && (
        <p id={`${inputId}-note`} role="alert" className="text-xs font-bold text-rose-900 mt-1">
          {note}
        </p>
      )}
      {failed && !isBusy && (
        <button
          type="button"
          onClick={() => {
            refocus.current = true;
            void upload(failed);
          }}
          className="min-h-[44px] text-[11px] font-bold text-slate-700 underline"
        >
          Try again
        </button>
      )}
    </li>
  );
}
