import { useEffect, useState } from 'react';
import type { ServiceCategory, ServiceProviderReviewItem } from '@buybuild/contracts/types';
import { zServiceProviderReviewItem } from '@buybuild/contracts/schemas';
import { Button } from '@buybuild/ui/Button';
import { fieldClass, serviceCall } from '../services.api';
export function ServiceAdminCatalogue({
  categories,
  run,
  busy,
}: {
  categories: ServiceCategory[];
  run: (path: string, input: unknown, method?: string) => Promise<void>;
  busy: boolean;
}) {
  const [people, setPeople] = useState<ServiceProviderReviewItem[]>([]),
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
      <h2 className="text-2xl font-bold">Provider review</h2>
      {error ? (
        <p role="alert">
          {error}{' '}
          <Button variant="ghost" onClick={() => retry((n) => n + 1)}>
            Try again
          </Button>
        </p>
      ) : null}
      {people.length ? (
        people.map((p) => (
          <form
            key={p.id}
            className="rounded-xl border border-slate-200 bg-white p-4 grid md:grid-cols-4 gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void run(
                `/admin/providers/${p.id}`,
                {
                  status: f.get('status'),
                  isVerified: f.get('verified') === 'on',
                  reason: f.get('reason'),
                },
                'PUT',
              ).then(() => retry((n) => n + 1));
            }}
          >
            <div>
              <h3 className="font-bold">{p.businessName}</h3>
              <p className="text-sm">
                {p.category} · {p.city}
              </p>
            </div>
            <label>
              Visibility
              <select
                name="status"
                className={fieldClass}
                defaultValue={p.status === 'published' ? 'published' : 'paused'}
              >
                <option value="published">Published</option>
                <option value="paused">Paused</option>
              </select>
              <span className="block">
                <input type="checkbox" name="verified" defaultChecked={p.isVerified} /> Evidence
                checked
              </span>
            </label>
            <label>
              Review reason / evidence checked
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
        ))
      ) : (
        <p>No providers to review.</p>
      )}
    </section>
  );
}
