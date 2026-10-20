import { useEffect, useState } from 'react';
import type { ListingDocument } from '@buybuild/contracts/types';
import {
  fetchMyListingDocuments,
  listingDocumentUrl,
  uploadListingDocument,
} from '../../../shared/api/listings.api';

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

export function ListingDocuments({ listingId }: { listingId: string }) {
  const [documents, setDocuments] = useState<ListingDocument[] | null>(null);
  const [error, setError] = useState('');
  const [busyKind, setBusyKind] = useState<string | null>(null);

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

  async function upload(kind: string, file: File) {
    if (file.size > MAX_BYTES) {
      setError('That file is over 8MB. Send a smaller scan or photo.');
      return;
    }

    setBusyKind(kind);
    setError('');
    try {
      const saved = await uploadListingDocument(listingId, kind, file);
      setDocuments((current) => [saved, ...(current ?? []).filter((row) => row.kind !== kind)]);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not upload that file.');
    } finally {
      setBusyKind(null);
    }
  }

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
        {KINDS.map(({ kind, label, hint }) => {
          const existing = documents?.find((row) => row.kind === kind);
          const inputId = `${kind}-${listingId}`;

          return (
            <li key={kind} className="rounded-xl border border-slate-200 p-3">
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
                type="file"
                accept={ACCEPT}
                disabled={busyKind === kind}
                className="mt-2 block w-full text-[11px] font-semibold text-slate-600 file:mr-3 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-black file:text-slate-700 hover:file:bg-slate-200"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void upload(kind, file);
                  event.target.value = '';
                }}
              />

              {busyKind === kind && (
                <p role="status" className="text-[11px] font-bold text-slate-600 mt-1">
                  Uploading…
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
