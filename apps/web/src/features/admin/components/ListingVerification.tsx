import { useState } from 'react';
import type { ListingDocument } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import {
  fetchListingDocumentsForReview,
  listingDocumentUrl,
  setListingVerification,
} from '../../../shared/api/listings.api';

const KIND_LABEL: Record<string, string> = {
  ownership_proof: 'Proof of ownership',
  agent_authorization: 'Authorisation letter',
};

/**
 * The badge, decided on what the poster actually sent.
 *
 * The documents load when the reviewer opens them, not when the queue does:
 * each look at someone's deeds is written to the audit log, and a queue of a
 * hundred listings would otherwise log a hundred looks nobody took. The badge
 * can only be granted once they have been opened and something is on file.
 */
export function ListingVerification({
  listingId,
  isVerified,
}: {
  listingId: string;
  isVerified: boolean;
}) {
  // Not opened yet, loading, could not be shown, or what is on file.
  const [documents, setDocuments] = useState<ListingDocument[] | 'closed' | 'loading' | 'failed'>(
    'closed',
  );
  const [verified, setVerified] = useState(isVerified);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');

  async function openDocuments() {
    setDocuments('loading');
    setLoadError('');
    try {
      setDocuments(await fetchListingDocumentsForReview(listingId));
    } catch (cause: unknown) {
      setDocuments('failed');
      setLoadError(cause instanceof Error ? cause.message : 'Could not load the documents.');
    }
  }

  const onFile = Array.isArray(documents) ? documents : null;

  async function decide(next: boolean) {
    setIsSaving(true);
    setError('');
    try {
      const result = await setListingVerification(listingId, next);
      setVerified(result.isVerified);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not change this listing.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
      <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
        Verification
      </p>

      {documents === 'closed' && (
        <Button
          variant="outline"
          size="sm"
          className="text-xs"
          onClick={() => void openDocuments()}
        >
          Check documents
        </Button>
      )}

      {documents === 'loading' && (
        <p role="status" className="text-xs font-semibold text-slate-500">
          Loading documents…
        </p>
      )}

      {documents === 'failed' && (
        <div role="alert" className="text-xs font-bold text-rose-900">
          {loadError}{' '}
          <Button
            variant="ghost"
            size="sm"
            className="text-xs"
            onClick={() => void openDocuments()}
          >
            Try again
          </Button>
        </div>
      )}

      {onFile?.length === 0 && (
        <p className="text-xs font-bold text-slate-600">
          Nothing on file. The badge cannot be granted until the poster uploads proof.
        </p>
      )}

      {onFile && onFile.length > 0 && (
        <ul className="space-y-1">
          {onFile.map((document) => (
            <li key={document.id} className="text-xs font-semibold text-slate-700">
              {KIND_LABEL[document.kind] ?? document.kind}:{' '}
              <a
                className="underline font-bold"
                href={listingDocumentUrl(document.id)}
                target="_blank"
                rel="noreferrer"
              >
                {document.fileName}
              </a>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p role="alert" className="text-xs font-bold text-rose-900">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
            verified ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-800'
          }`}
        >
          {verified ? 'Verified' : 'Not verified'}
        </span>

        <Button
          variant="outline"
          size="sm"
          className="text-xs"
          disabled={isSaving || (!verified && !onFile?.length)}
          onClick={() => void decide(!verified)}
        >
          {verified ? 'Remove badge' : 'Mark as verified'}
        </Button>
      </div>
    </div>
  );
}
