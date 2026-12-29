import { useId, useState } from 'react';
import type { ListingDocument } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import {
  fetchListingDocumentsForReview,
  listingDocumentUrl,
  reviewListingDocuments,
  setListingVerification,
} from '../../../shared/api/listings.api';
import { ReasonDialog } from './ReasonDialog';

/** What the API takes as a reason on a document decision or a removed badge. */
const REASON_MIN = 3;
const REASON_MAX = 300;

type Asking = 'rejected' | 'more_needed' | 'remove_badge' | null;

const DIALOG: Record<
  Exclude<Asking, null>,
  { title: string; description: string; confirm: string; presets: readonly string[] }
> = {
  rejected: {
    title: 'Reject these documents',
    description: 'The poster is told these documents were not accepted, with your reason. The listing stays as it is.',
    confirm: 'Reject documents',
    presets: ['The document is unreadable.', 'The name on it does not match the poster.', 'It is for a different property.'],
  },
  more_needed: {
    title: 'Ask for more information',
    description: 'The poster is sent what you need and can upload again from their listings.',
    confirm: 'Ask for more',
    presets: ['Please add the latest property tax receipt.', 'Please add the full sale deed, every page.', 'Please add the owner’s authorisation letter.'],
  },
  remove_badge: {
    title: 'Remove the verified badge',
    description: 'The badge comes off at once. Your reason is kept in the audit log; the poster is not sent it.',
    confirm: 'Remove badge',
    presets: ['The document was not genuine.', 'The ownership has changed.', 'The badge was granted in error.'],
  },
};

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
  const [asking, setAsking] = useState<Asking>(null);
  const [notice, setNotice] = useState('');
  const whyId = useId();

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
  const canDecide = verified || Boolean(onFile?.length);

  async function decide(next: boolean, reason?: string) {
    setIsSaving(true);
    setError('');
    try {
      const result = await setListingVerification(listingId, next, reason);
      setVerified(result.isVerified);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not change this listing.');
    } finally {
      setIsSaving(false);
    }
  }

  // The dialog's own errors stay in the dialog; the badge's go through `decide`.
  async function confirm(reason: string) {
    if (asking === 'remove_badge') {
      await setListingVerification(listingId, false, reason).then((result) => setVerified(result.isVerified));
      setNotice('Badge removed.');
    } else if (asking) {
      await reviewListingDocuments(listingId, asking, reason);
      setNotice(asking === 'rejected' ? 'Documents rejected. The poster has been told.' : 'Asked the poster for more. They have been told.');
    }
    setAsking(null);
  }

  const dialog = asking ? DIALOG[asking] : null;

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
        <p id={whyId} className="text-xs font-bold text-slate-600">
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

      {documents !== 'closed' && documents !== 'loading' && documents !== 'failed' && (
        <div className="flex flex-wrap gap-2">
          {onFile && onFile.length > 0 && (
            <Button variant="outline" size="sm" className="text-xs" onClick={() => setAsking('rejected')}>
              Reject documents
            </Button>
          )}
          <Button variant="outline" size="sm" className="text-xs" onClick={() => setAsking('more_needed')}>
            Ask for more information
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-bold text-rose-900">
          {error}
        </p>
      )}
      <p role="status" className="text-xs font-bold text-emerald-900">
        {notice}
      </p>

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
          disabled={isSaving || !canDecide}
          aria-describedby={canDecide ? undefined : whyId}
          onClick={() => (verified ? setAsking('remove_badge') : void decide(true))}
        >
          {verified ? 'Remove badge' : 'Mark as verified'}
        </Button>
        {!canDecide && !onFile && (
          <p id={whyId} className="text-xs font-medium text-on-surface-variant">
            Check the documents first.
          </p>
        )}
      </div>

      <ReasonDialog
        isOpen={asking !== null}
        title={dialog?.title ?? ''}
        description={dialog?.description ?? ''}
        confirmLabel={dialog?.confirm ?? ''}
        minLength={REASON_MIN}
        maxLength={REASON_MAX}
        presets={dialog?.presets}
        onConfirm={confirm}
        onClose={() => setAsking(null)}
      />
    </div>
  );
}
