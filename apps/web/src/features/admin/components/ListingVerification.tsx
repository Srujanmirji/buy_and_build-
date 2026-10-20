import { useEffect, useState } from 'react';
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
 * The documents are listed here rather than behind another click because the
 * decision is the documents: the server refuses to verify a listing with
 * nothing on file, so an empty list is a decision already made.
 */
export function ListingVerification({
  listingId,
  isVerified,
}: {
  listingId: string;
  isVerified: boolean;
}) {
  const [documents, setDocuments] = useState<ListingDocument[] | null>(null);
  const [verified, setVerified] = useState(isVerified);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;

    fetchListingDocumentsForReview(listingId)
      .then((rows) => isCurrent && setDocuments(rows))
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        setDocuments([]);
        setError(cause instanceof Error ? cause.message : 'Could not load the documents.');
      });

    return () => {
      isCurrent = false;
    };
  }, [listingId]);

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

      {documents === null && (
        <p role="status" className="text-xs font-semibold text-slate-500">
          Loading documents…
        </p>
      )}

      {documents?.length === 0 && (
        <p className="text-xs font-bold text-slate-600">
          Nothing on file. The badge cannot be granted until the poster uploads proof.
        </p>
      )}

      {documents && documents.length > 0 && (
        <ul className="space-y-1">
          {documents.map((document) => (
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
          disabled={isSaving || (!verified && documents?.length === 0)}
          onClick={() => void decide(!verified)}
        >
          {verified ? 'Remove badge' : 'Mark as verified'}
        </Button>
      </div>
    </div>
  );
}
