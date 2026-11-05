import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { ProfessionalDetail } from '@buybuild/contracts/types';
import { zProfessionalDetail } from '@buybuild/contracts/schemas';
import { formatINR } from '@buybuild/utils/formatters';
import { Button } from '@buybuild/ui/Button';
import { serviceCall } from '../services.api';
export function ProfessionalProfileTabs({
  code,
  initialData,
  tabInUrl = true,
}: {
  code: string;
  initialData?: ProfessionalDetail;
  /** False inside a dialog, where a URL change would re-run the page behind it. */
  tabInUrl?: boolean;
}) {
  const [data, setData] = useState<ProfessionalDetail | null>(initialData ?? null),
    [error, setError] = useState(''),
    [attempt, retry] = useState(0);
  const [params, setParams] = useSearchParams();
  const [localTab, setLocalTab] = useState('about');
  const urlTab = ['about', 'services', 'portfolio', 'reviews'].includes(params.get('tab') ?? '')
    ? params.get('tab')!
    : 'about';
  const tab = tabInUrl ? urlTab : localTab;
  useEffect(() => {
    if (initialData) {
      setData(initialData);
      return;
    }
    let current = true;
    serviceCall(`/professionals/${encodeURIComponent(code)}`, zProfessionalDetail)
      .then((d) => {
        if (current) {
          setData(d);
          setError('');
        }
      })
      .catch((e: unknown) => {
        if (current) setError(e instanceof Error ? e.message : 'Could not load profile details.');
      });
    return () => {
      current = false;
    };
  }, [code, attempt, initialData]);
  if (error)
    return (
      <div role="alert" className="mt-6 rounded-xl border p-4">
        {error}
        <Button variant="ghost" onClick={() => retry((n) => n + 1)}>
          Reload profile details
        </Button>
      </div>
    );
  if (!data)
    return (
      <div role="status" className="mt-6 h-32 rounded-xl animate-pulse bg-slate-100">
        <span className="sr-only">Loading professional details…</span>
      </div>
    );
  const profile = data.profile,
    expert = profile?.isExpert;
  return (
    <section className="service-profile-tabs mt-6 space-y-5">
      <div
        role="tablist"
        aria-label="Professional information"
        className="flex overflow-x-auto border-b gap-2"
      >
        {['about', 'services', 'portfolio', 'reviews'].map((t) => (
          <button
            role="tab"
            aria-selected={tab === t}
            tabIndex={tab === t ? 0 : -1}
            aria-controls={`professional-${t}`}
            id={`tab-${t}`}
            key={t}
            onKeyDown={(event) => {
              const tabs = Array.from(
                event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                  '[role=tab]',
                ) ?? [],
              );
              const index = tabs.indexOf(event.currentTarget);
              const next =
                event.key === 'ArrowRight'
                  ? (index + 1) % tabs.length
                  : event.key === 'ArrowLeft'
                    ? (index + tabs.length - 1) % tabs.length
                    : event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? tabs.length - 1
                        : -1;
              if (next >= 0) {
                event.preventDefault();
                tabs[next]?.focus();
                tabs[next]?.click();
              }
            }}
            className={`px-4 py-3 capitalize font-bold border-b-2 ${tab === t ? 'border-primary text-primary' : 'border-transparent'}`}
            onClick={() => {
              if (!tabInUrl) return setLocalTab(t);
              const next = new URLSearchParams(params);
              next.set('tab', t);
              setParams(next, { replace: true });
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`professional-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'about' ? (
          <div className="rounded-2xl border bg-white p-5 space-y-4">
            <h2 className="text-xl font-bold">About {data.provider.businessName}</h2>
            <p className="whitespace-pre-line text-sm">
              {data.provider.about || 'This professional has not added an introduction yet.'}
            </p>
            {profile ? (
              <>
                <h3 className="font-bold">Specializations</h3>
                <div className="flex flex-wrap gap-2">
                  {profile.specializations.length ? (
                    profile.specializations.map((s) => (
                      <span className="rounded-full bg-slate-100 px-3 py-2 text-xs" key={s}>
                        {s}
                      </span>
                    ))
                  ) : (
                    <p className="text-sm">No specializations listed.</p>
                  )}
                </div>
                <h3 className="font-bold">Qualifications & experience</h3>
                <p className="text-sm whitespace-pre-line">
                  {profile.credentials || 'No qualifications added.'}
                </p>
                <p className="text-sm">
                  Languages: {profile.languages.join(', ') || 'Not specified'}
                </p>
              </>
            ) : null}
          </div>
        ) : null}
        {tab === 'services' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {data.offerings.length ? (
              data.offerings.map((o) => (
                <article className="rounded-2xl border bg-white p-5 space-y-3" key={o.id}>
                  <h3 className="font-bold text-lg">{o.title}</h3>
                  <p className="text-sm whitespace-pre-line">{o.inclusions}</p>
                  {/* Experts sell a consultation at a fee. For trades the platform
                      only connects people; the price is theirs to agree. */}
                  {expert ? (
                    <>
                      <strong className="block">
                        {formatINR(o.pricePaise)} / {o.unit}
                      </strong>
                      <p className="text-xs">
                        {o.slots.filter((s) => s.reserved < s.capacity).length} available
                        appointment slots
                      </p>
                    </>
                  ) : (
                    <p className="text-xs">Price agreed directly with the professional.</p>
                  )}
                  <Link
                    className="inline-flex rounded-xl bg-brand-ink px-4 py-2 text-white text-sm font-bold"
                    to={
                      expert
                        ? `/services/experts/${code}/book?offering=${o.id}`
                        : `/services/${code}#contact`
                    }
                  >
                    {expert ? 'Book consultation' : 'Connect'}
                  </Link>
                </article>
              ))
            ) : (
              <div className="service-profile-service-empty">
                <h3>{expert ? 'Consultations' : data.provider.category.replace(/_/g, ' ')}</h3>
                <p>
                  {expert
                    ? 'No consultations have been published yet.'
                    : data.provider.about ||
                      'Contact this professional to discuss the work you need.'}
                </p>
                {!expert ? (
                  <Link
                    className="service-button service-button-primary"
                    to={`/services/${code}#contact`}
                  >
                    Connect
                  </Link>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
        {tab === 'portfolio' ? (
          <div className="grid sm:grid-cols-2 gap-4">
            {data.portfolio.length ? (
              data.portfolio.map((p) => (
                <article key={p.id} className="rounded-2xl border bg-white overflow-hidden">
                  {p.imageUrl ? (
                    <img
                      src={p.imageUrl}
                      alt={p.title}
                      className="w-full h-56 object-cover"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : null}
                  <div className="p-5 space-y-3">
                    <h3 className="font-bold text-lg">{p.title}</h3>
                    <details>
                      <summary className="text-primary cursor-pointer text-sm font-bold">
                        Read project details
                      </summary>
                      <p className="mt-2 whitespace-pre-line text-sm">{p.description}</p>
                    </details>
                    <p className="text-xs text-on-surface-variant">
                      {p.category} · {p.year} · {p.city}
                    </p>
                  </div>
                </article>
              ))
            ) : (
              <p>No portfolio projects added yet.</p>
            )}
          </div>
        ) : null}
        {tab === 'reviews' ? (
          <div className="space-y-4">
            <h2 className="text-xl font-bold">Reviews from completed jobs</h2>
            {data.reviews.length ? (
              data.reviews.map((r) => (
                <article key={r.id} className="rounded-2xl border bg-white p-5">
                  <strong>{r.rating}/5</strong>
                  <p className="mt-2 text-sm">{r.body}</p>
                </article>
              ))
            ) : (
              <p>No completed-job reviews yet.</p>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
