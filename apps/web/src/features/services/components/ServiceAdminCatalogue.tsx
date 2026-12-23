import { useEffect, useState } from 'react';
import type { ServiceCategory, ServiceProviderReviewItem } from '@buybuild/contracts/types';
import { zServiceProviderReviewItem } from '@buybuild/contracts/schemas';
import { Button } from '@buybuild/ui/Button';
import { fieldClass, serviceCall } from '../services.api';
import { ProviderEvidencePanel, withOneDecided } from './ProviderEvidencePanel';

/** A business's status in words, for the reviewer. */
const STATUS_TEXT: Record<string, string> = {
  published: 'Live',
  unavailable: 'Paused by owner',
  paused: 'Paused by team',
  pending_review: 'Waiting for review',
  archived: 'Unlisted',
};

/**
 * What the reviewer may choose for each status. A business its owner paused
 * can only be paused by the team; publishing it would undo the owner (the API
 * refuses that). One waiting for review starts with nothing chosen, so a save
 * is always a decision.
 */
function visibilityOptions(status: string): { value: string; label: string }[] {
  if (status === 'unavailable') return [{ value: 'paused', label: 'Pause (team)' }];
  if (status === 'pending_review')
    return [
      { value: 'published', label: 'Publish' },
      { value: 'paused', label: 'Keep paused' },
    ];
  return [
    { value: 'published', label: 'Published' },
    { value: 'paused', label: 'Paused' },
  ];
}

export function ServiceAdminCatalogue({
  categories,
  run,
  busy,
}: {
  categories: ServiceCategory[];
  run: (path: string, input: unknown, method?: string) => Promise<void>;
  busy: boolean;
}) {
  return (
    <details className="rounded-2xl border border-slate-200 bg-white p-5">
      <summary className="font-bold cursor-pointer">Add a service or category</summary>
      <p className="text-sm mt-2">
        Use an existing category key or create one. Service IDs stay fixed; offerings and jobs
        refer to them.
      </p>
      <form
        className="grid md:grid-cols-2 gap-3 mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void run(
            '/admin/catalogue',
            Object.fromEntries([...f.entries(), ['isActive', f.get('isActive') === 'on']]),
          );
        }}
      >
        {[
          ['id', 'Service key'],
          ['category', 'Category key'],
          ['categoryName', 'Category name'],
          ['name', 'Service name'],
        ].map(([key, title]) => (
          <label key={key}>
            {title}
            <input
              name={key}
              className={fieldClass}
              minLength={3}
              required
              list={key === 'category' ? 'category-keys' : undefined}
            />
          </label>
        ))}
        <datalist id="category-keys">
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </datalist>
        <label>
          Group
          <select name="group" className={fieldClass}>
            {['Construction', 'Repairs', 'Home', 'Other', 'Experts'].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <label>
          Main flow
          <select name="mode" className={fieldClass}>
            {['contact', 'quote', 'package'].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <label>
          Job niche
          <select name="niche" className={fieldClass}>
            {['project', 'repair', 'visit', 'recurring', 'consultation'].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <label>
          Description
          <input name="description" className={fieldClass} minLength={5} required />
        </label>
        <label>
          <input type="checkbox" name="isActive" defaultChecked /> Available for discovery
        </label>
        <Button type="submit" disabled={busy}>
          Add service
        </Button>
      </form>
    </details>
  );
}

/** Publish or pause each business, with the reason. */
export function ProviderReview({
  run,
  busy,
  canSeeEvidence,
}: {
  run: (path: string, input: unknown, method?: string) => Promise<void>;
  busy: boolean;
  /** Evidence is for the verification team alone; the server refuses anyone else. */
  canSeeEvidence: boolean;
}) {
  const [people, setPeople] = useState<ServiceProviderReviewItem[] | null>(null),
    [error, setError] = useState(''),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    serviceCall('/admin/providers', zServiceProviderReviewItem.array())
      .then((p) => {
        if (current) setPeople(p);
      })
      .catch((e: unknown) => {
        if (current) setError(e instanceof Error ? e.message : 'Could not load provider reviews.');
      });
    return () => {
      current = false;
    };
  }, [attempt]);
  return (
    <section className="space-y-5">
      <h2 className="text-2xl font-bold">Provider review</h2>
      {error ? (
        <p role="alert">
          {error}{' '}
          <Button variant="ghost" onClick={() => retry((n) => n + 1)}>
            Try again
          </Button>
        </p>
      ) : null}
      {people === null && !error ? (
        <p role="status">Loading providers to review…</p>
      ) : people?.length ? (
        people.map((p) => (
          <div key={p.id} className="space-y-2">
            <form
              className="rounded-xl border border-slate-200 bg-white p-4 grid md:grid-cols-4 gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void run(
                  `/admin/providers/${p.id}`,
                  {
                    // The badge isn't set here: it follows the evidence approved below.
                    status: f.get('status'),
                    reason: f.get('reason'),
                  },
                  'PUT',
                ).then(() => retry((n) => n + 1));
              }}
            >
              <div>
                <h3 className="font-bold">{p.businessName}</h3>
                <p className="text-sm">
                  {p.category} · {p.city} · {STATUS_TEXT[p.status] ?? p.status}
                </p>
                {p.editedSinceReview ? (
                  <p className="text-sm font-bold">Edited since last review</p>
                ) : null}
                {p.pendingCheckCount > 0 ? (
                  <p className="text-sm font-bold">Evidence waiting</p>
                ) : null}
              </div>
              <div>
                <label>
                  Visibility
                  <select
                    name="status"
                    className={fieldClass}
                    required
                    defaultValue={
                      p.status === 'pending_review'
                        ? ''
                        : p.status === 'published'
                          ? 'published'
                          : 'paused'
                    }
                  >
                    {p.status === 'pending_review' ? (
                      <option value="" disabled>
                        Choose…
                      </option>
                    ) : null}
                    {visibilityOptions(p.status).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Review reason
                <textarea
                  name="reason"
                  className={fieldClass}
                  defaultValue={p.reviewerFeedback ?? ''}
                  required
                  minLength={10}
                  maxLength={2000}
                />
              </label>
              <Button type="submit" disabled={busy}>
                Save review
              </Button>
            </form>
            {canSeeEvidence ? (
              <ProviderEvidencePanel
                providerId={p.id}
                businessName={p.businessName}
                onPendingDecided={() => setPeople((now) => withOneDecided(now, p.id))}
              />
            ) : null}
          </div>
        ))
      ) : (
        <p>No providers to review.</p>
      )}
    </section>
  );
}
