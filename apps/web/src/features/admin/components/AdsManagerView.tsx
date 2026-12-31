import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdInput, AdminAd, AdStatus } from '@buybuild/contracts/types';
import { refusalOf } from '../../../shared/lib/file-refusal';
import { settleUpload } from '../../../shared/lib/settle-upload';
import { createAd, deleteAd, fetchAdminAds, setAdImage, updateAd } from '../ads-admin.api';
import { AD_PROGRESS_ID, AdForm, PLACEMENT_LABELS } from './AdForm';

const STATUS: Record<AdStatus, { label: string; className: string }> = {
  live: { label: 'Live', className: 'bg-emerald-100 text-emerald-900' },
  scheduled: { label: 'Scheduled', className: 'bg-sky-100 text-sky-900' },
  paused: { label: 'Paused', className: 'bg-amber-100 text-amber-900' },
  ended: { label: 'Ended', className: 'bg-slate-100 text-slate-700' },
  needs_image: { label: 'Needs an image', className: 'bg-rose-100 text-rose-900' },
};

/** What the form says after "Cancel upload", by what the server was found to hold. */
const AFTER_CANCEL: Record<Awaited<ReturnType<typeof settleUpload>>, string> = {
  sent: 'The picture was already sent, and the ad has it now. Choose another to replace it, or pause the ad.',
  cancelled: 'Upload cancelled. The other details are saved. Save again to send the picture.',
  unknown: 'The other details are saved. Check in the list whether the picture was sent before you save again.',
};

const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

function clickRate(ad: AdminAd): string {
  if (ad.impressions === 0) return '—';
  return `${((ad.clicks / ad.impressions) * 100).toFixed(1)}%`;
}

/** The form keeps what is typed for as long as its `key` stays the same. */
type Editing = { mode: 'closed' } | { mode: 'create'; key: string } | { mode: 'edit'; ad: AdminAd; key: string };

/**
 * The ads staff run on the property pages. Admin-only until self-serve ads
 * can be paid for; every change is in the audit log.
 */
export function AdsManagerView() {
  const [ads, setAds] = useState<AdminAd[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [editing, setEditing] = useState<Editing>({ mode: 'closed' });
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setAds(await fetchAdminAds());
    } catch (cause: unknown) {
      setLoadError(cause instanceof Error ? cause.message : 'Could not load ads.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // The button that closed the form goes with it, so the keyboard goes back to where the form came from.
  const newAdButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (editing.mode === 'closed' && wasOpen.current) newAdButton.current?.focus();
    wasOpen.current = editing.mode !== 'closed';
  }, [editing.mode]);

  /** The server may have the picture already, so it is asked before the form says what happened. */
  async function settleCancel(saved: AdminAd, key: string): Promise<string> {
    let held = saved;
    const outcome = await settleUpload(async () => {
      held = (await fetchAdminAds()).find((each) => each.id === saved.id) ?? saved;
      return held.imageUrl !== saved.imageUrl;
    });
    setEditing({ mode: 'edit', ad: held, key });
    void load();
    return AFTER_CANCEL[outcome];
  }

  /** Throws what the form should say, and the form stays open with it. */
  async function handleSubmit(input: AdInput, image: File | null, signal: AbortSignal) {
    if (editing.mode === 'closed') return;
    setNotice('');
    setActionError('');
    setIsSaving(true);
    try {
      const saved = editing.mode === 'edit' ? await updateAd(editing.ad.id, input) : await createAd(input);
      if (image !== null) {
        try {
          await setAdImage(saved.id, image, signal);
        } catch (cause: unknown) {
          // The same form now edits the saved ad, so saving again does not add a second one.
          if (signal.aborted) throw new Error(await settleCancel(saved, editing.key), { cause });
          setEditing({ mode: 'edit', ad: saved, key: editing.key });
          void load();
          const refusal = refusalOf(cause);
          const reason = cause instanceof Error ? cause.message : 'The upload failed.';
          throw new Error(
            refusal
              ? `The ad was saved but its image was not: ${refusal} Then save again.`
              : `The ad was saved but its image was not: ${reason} Save again to send it.`,
            { cause },
          );
        }
      }
      setEditing({ mode: 'closed' });
      setNotice(editing.mode === 'edit' ? 'Saved.' : 'Ad created.');
    } finally {
      setIsSaving(false);
    }
    await load();
  }

  async function run(action: () => Promise<unknown>, done: string) {
    setActionError('');
    setNotice('');
    try {
      await action();
      setNotice(done);
      await load();
    } catch (cause: unknown) {
      setActionError(cause instanceof Error ? cause.message : 'That did not work.');
    }
  }

  function handleDelete(ad: AdminAd) {
    if (!window.confirm(`Delete “${ad.headline}”? Its image and counts are removed and cannot be brought back.`)) {
      return;
    }
    void run(() => deleteAd(ad.id), 'Ad deleted.');
  }

  return (
    <div className="space-y-6" data-testid="ads-manager">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-on-surface">Ads</h2>
          <p className="max-w-2xl text-sm text-on-surface-variant">
            One ad shows per placement at a time: a city-targeted ad before one for every city, then
            the latest start. With nothing live, the slot shows nothing.
          </p>
        </div>
        {editing.mode === 'closed' && (
          <button
            ref={newAdButton}
            type="button"
            onClick={() => setEditing({ mode: 'create', key: 'new' })}
            className="min-h-11 rounded-xl bg-brand-ink px-4 py-2 text-sm font-bold text-white"
          >
            New ad
          </button>
        )}
      </div>

      {notice !== '' && (
        <p role="status" className="text-sm font-bold text-emerald-700">
          {notice}
        </p>
      )}
      {actionError !== '' && (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {actionError}
        </p>
      )}

      {editing.mode !== 'closed' && (
        <AdForm
          key={editing.key}
          ad={editing.mode === 'edit' ? editing.ad : undefined}
          onSubmit={handleSubmit}
          onCancel={() => setEditing({ mode: 'closed' })}
        />
      )}

      <AdList
        ads={ads}
        loadError={loadError}
        isSaving={isSaving}
        onRetry={() => void load()}
        onEdit={(ad) => setEditing({ mode: 'edit', ad, key: ad.id })}
        onToggle={(ad) =>
          void run(() => updateAd(ad.id, { isActive: !ad.isActive }), ad.isActive ? 'Paused.' : 'Resumed.')
        }
        onDelete={handleDelete}
      />
    </div>
  );
}

function AdList({
  ads,
  loadError,
  isSaving,
  onRetry,
  onEdit,
  onToggle,
  onDelete,
}: {
  ads: AdminAd[] | null;
  loadError: string;
  /** A form is being saved: opening another one would lose it. */
  isSaving: boolean;
  onRetry: () => void;
  onEdit: (ad: AdminAd) => void;
  onToggle: (ad: AdminAd) => void;
  onDelete: (ad: AdminAd) => void;
}) {
  if (loadError !== '') {
    return (
      <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
        <p className="font-bold">{loadError}</p>
        <button type="button" onClick={onRetry} className="mt-2 min-h-11 font-bold underline">
          Try again
        </button>
      </div>
    );
  }

  if (ads === null) {
    return (
      <ul aria-label="Loading ads" aria-busy="true" className="space-y-3">
        {[0, 1, 2].map((row) => (
          <li key={row} className="h-24 animate-pulse rounded-2xl bg-surface-variant motion-reduce:animate-none" />
        ))}
      </ul>
    );
  }

  if (ads.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-outline-variant p-6 text-sm text-on-surface-variant">
        No ads yet. Until one is live, every ad slot on the site shows nothing.
      </p>
    );
  }

  return (
    <ul className="space-y-3" aria-label="Ads">
      {ads.map((ad) => (
        <li
          key={ad.id}
          className="flex flex-wrap items-center gap-4 rounded-2xl border border-outline-variant bg-white p-4"
        >
          {ad.imageUrl ? (
            <img src={ad.imageUrl} alt="" width={160} height={90} loading="lazy" className="h-[90px] w-40 rounded-lg object-cover" />
          ) : (
            <span className="flex h-[90px] w-40 items-center justify-center rounded-lg bg-surface-variant text-xs text-on-surface-variant">
              No image
            </span>
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-on-surface">{ad.headline}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS[ad.status].className}`}>
                {STATUS[ad.status].label}
              </span>
            </p>
            <p className="text-xs text-on-surface-variant">
              {ad.advertiserName} · {PLACEMENT_LABELS[ad.placement]} · {ad.city ?? 'Every city'}
            </p>
            <p className="text-xs text-on-surface-variant">
              {dateFormat.format(new Date(ad.startsAt))} – {dateFormat.format(new Date(ad.endsAt))} ·{' '}
              {ad.impressions} views · {ad.clicks} clicks · {clickRate(ad)} click rate
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isSaving}
              aria-describedby={isSaving ? AD_PROGRESS_ID : undefined}
              onClick={() => onEdit(ad)}
              aria-label={`Edit ${ad.headline}`}
              className="min-h-11 rounded-xl border border-outline-variant px-3 text-sm font-bold text-on-surface disabled:opacity-60"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => onToggle(ad)}
              aria-label={`${ad.isActive ? 'Pause' : 'Resume'} ${ad.headline}`}
              className="min-h-11 rounded-xl border border-outline-variant px-3 text-sm font-bold text-on-surface"
            >
              {ad.isActive ? 'Pause' : 'Resume'}
            </button>
            <button
              type="button"
              onClick={() => onDelete(ad)}
              aria-label={`Delete ${ad.headline}`}
              className="min-h-11 rounded-xl border border-rose-300 px-3 text-sm font-bold text-rose-800"
            >
              Delete
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
