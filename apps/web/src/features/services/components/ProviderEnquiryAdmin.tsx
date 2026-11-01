import { useEffect, useState } from 'react';
import type { ProviderEnquiryItem } from '@buybuild/contracts/types';
import { zProviderEnquiryItem } from '@buybuild/contracts/schemas';
import { Button } from '@buybuild/ui/Button';
import { serviceCall, mutateService, fieldClass } from '../services.api';
export function ProviderEnquiryAdmin() {
  const [data, setData] = useState<ProviderEnquiryItem[] | null>(null),
    [error, setError] = useState(''),
    [attempt, retry] = useState(0),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    serviceCall('/admin/enquiries', zProviderEnquiryItem.array())
      .then((d) => {
        if (current) {
          setData(d);
          setError('');
        }
      })
      .catch((e: unknown) => {
        if (current) setError(e instanceof Error ? e.message : 'Could not load enquiries.');
      });
    return () => {
      current = false;
    };
  }, [attempt]);
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold">Service provider enquiries</h2>
      {error ? (
        <div role="alert">
          {error}
          <Button variant="ghost" onClick={() => retry((n) => n + 1)}>
            Reload enquiries
          </Button>
        </div>
      ) : null}
      {!data && !error ? (
        <p role="status">Loading enquiries…</p>
      ) : data?.length ? (
        data.map((e) => (
          <article key={e.id} className="rounded-2xl border bg-white p-5 space-y-3">
            <h3 className="font-bold">{e.name}</h3>
            <p className="text-sm">
              {e.phone} · {e.email}
            </p>
            <p className="text-xs">{new Date(e.createdAt).toLocaleString()}</p>
            <form
              className="grid sm:grid-cols-3 gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                const f = new FormData(event.currentTarget);
                setBusy(true);
                void mutateService(
                  `/admin/enquiries/${e.id}`,
                  { status: f.get('status'), reason: f.get('reason') },
                  'PUT',
                )
                  .then(() => retry((n) => n + 1))
                  .catch((err: unknown) =>
                    setError(err instanceof Error ? err.message : 'Could not review enquiry.'),
                  )
                  .finally(() => setBusy(false));
              }}
            >
              <label>
                Status
                <select name="status" className={fieldClass} defaultValue={e.status}>
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="closed">Closed</option>
                </select>
              </label>
              <label>
                Review note
                <input
                  name="reason"
                  className={fieldClass}
                  minLength={5}
                  maxLength={2000}
                  required
                />
              </label>
              <Button type="submit" disabled={busy}>
                Save enquiry status
              </Button>
            </form>
          </article>
        ))
      ) : data ? (
        <p>No provider enquiries yet.</p>
      ) : null}
    </section>
  );
}
