import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { ServiceCatalogue } from '@buybuild/contracts/types';
import { catalogue } from '../services.api';
import { Button } from '@buybuild/ui/Button';
export function ServiceCataloguePanel() {
  const [data, setData] = useState<ServiceCatalogue | null>(null),
    [error, setError] = useState(''),
    [attempt, retry] = useState(0);
  const [params] = useSearchParams();
  const q = (params.get('q') ?? '').toLowerCase();
  useEffect(() => {
    let current = true;
    setError('');
    catalogue()
      .then((d) => {
        if (current) setData(d);
      })
      .catch((e: unknown) => {
        if (current) setError(e instanceof Error ? e.message : 'Could not load services.');
      });
    return () => {
      current = false;
    };
  }, [attempt]);
  return (
    <section
      className="max-w-7xl mx-auto px-4 md:px-8 py-8 space-y-5"
      aria-label="Service catalogue"
    >
      <div className="flex flex-wrap justify-between gap-4">
        <div>
          <h2 className="font-heading text-2xl font-extrabold text-on-surface">
            Build, repair and care for your home
          </h2>
          <p className="mt-2 text-sm text-on-surface-variant">
            Contact a specialist, compare quotes or book a provider package.
          </p>
          <p className="mt-1 text-sm text-on-surface-variant">
            Prices and availability come from providers. Pay your provider directly.
          </p>
        </div>
        <Link to="/services/workspace" className="text-primary font-bold py-3">
          My service requests &amp; jobs →
        </Link>
      </div>
      {error ? (
        <div role="alert" className="rounded-xl border border-rose-200 p-4">
          <p>{error}</p>
          <Button variant="outline" onClick={() => retry((n) => n + 1)}>
            Try again
          </Button>
        </div>
      ) : !data ? (
        <div role="status" className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-100 animate-pulse" />
          ))}
          <span className="sr-only">Loading services…</span>
        </div>
      ) : (
        [...new Set(data.categories.map((c) => c.group))].map((group) => {
          const categories = data.categories.filter((c) => c.group === group);
          const ids = new Set(categories?.map((c) => c.slug));
          const services = data.services.filter(
            (s) =>
              ids.has(s.category) &&
              s.isActive &&
              (!q || `${s.name} ${s.description}`.toLowerCase().includes(q)),
          );
          return services.length ? (
            <div key={group}>
              <h3 className="text-sm font-bold text-on-surface-variant mb-3">{group}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {services.map((s) => (
                  <Link
                    key={s.id}
                    to={
                      s.niche === 'consultation'
                        ? `/services/experts?type=${encodeURIComponent(s.name.replace(/ consultation$/, ''))}`
                        : `/services/request?service=${encodeURIComponent(s.id)}`
                    }
                    className="rounded-2xl bg-white border border-slate-200 p-4 no-underline hover:border-primary focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span className="block font-bold text-on-surface">{s.name}</span>
                    <span className="block text-xs text-on-surface-variant mt-2">
                      {s.mode === 'package'
                        ? 'Packages & appointments'
                        : s.mode === 'quote'
                          ? 'Request & compare quotes'
                          : 'Find a specialist'}{' '}
                      →
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null;
        })
      )}
      {data && data.services.length === 0 ? (
        <p role="status">No services are available yet.</p>
      ) : null}
    </section>
  );
}
