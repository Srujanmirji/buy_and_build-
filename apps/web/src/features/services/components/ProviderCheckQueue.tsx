import { useEffect, useState } from 'react';
import type { ServiceProviderReviewItem } from '@buybuild/contracts/types';
import { zServiceProviderReviewItem } from '@buybuild/contracts/schemas';
import { Button } from '@buybuild/ui/Button';
import { serviceCall } from '../services.api';
import { ProviderEvidencePanel, withOneDecided } from './ProviderEvidencePanel';

/**
 * Every services business with the evidence it sent. Publishing or hiding one
 * stays with admins, on the service operations page.
 */
export function ProviderCheckQueue() {
  const [providers, setProviders] = useState<ServiceProviderReviewItem[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  // Evidence is a request per business, so it loads when one is first opened,
  // and then stays mounted so hiding it loses no typed note or late error.
  // true: shown; false: hidden; absent: never opened.
  const [shown, setShown] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let isCurrent = true;
    setError('');
    serviceCall('/admin/providers', zServiceProviderReviewItem.array())
      .then((found) => isCurrent && setProviders(found))
      .catch((cause: unknown) => {
        if (isCurrent)
          setError(cause instanceof Error ? cause.message : 'Could not load businesses.');
      });
    return () => {
      isCurrent = false;
    };
  }, [attempt]);

  return (
    <section aria-labelledby="provider-checks-heading" className="space-y-4">
      <h2
        id="provider-checks-heading"
        className="font-heading font-extrabold text-3xl text-slate-900"
      >
        Services businesses
      </h2>

      {error ? (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {error}{' '}
          <Button variant="ghost" onClick={() => setAttempt((count) => count + 1)}>
            Try again
          </Button>
        </div>
      ) : providers === null ? (
        <p role="status" className="py-6 text-sm font-bold text-slate-500">
          Loading businesses…
        </p>
      ) : providers.length === 0 ? (
        <p className="py-6 text-sm font-semibold text-slate-500">
          No services businesses to check.
        </p>
      ) : (
        <ul className="space-y-4">
          {providers.map((provider) => (
            <li key={provider.id} className="space-y-2">
              <h3 className="font-bold text-slate-900">{provider.businessName}</h3>
              <p className="text-xs font-semibold text-slate-500">
                {provider.city} · {provider.listingCode}
              </p>
              {provider.pendingCheckCount > 0 ? (
                <p className="text-sm font-bold text-slate-900">Evidence waiting</p>
              ) : null}
              <Button
                variant="ghost"
                aria-expanded={shown[provider.id] === true}
                aria-label={`${shown[provider.id] ? 'Hide' : 'Show'} evidence from ${provider.businessName}`}
                onClick={() => setShown((now) => ({ ...now, [provider.id]: !now[provider.id] }))}
              >
                {shown[provider.id] ? 'Hide' : 'Show'} evidence
              </Button>
              {provider.id in shown && (
                <div hidden={!shown[provider.id]}>
                  <ProviderEvidencePanel
                    providerId={provider.id}
                    businessName={provider.businessName}
                    onPendingDecided={() => setProviders((now) => withOneDecided(now, provider.id))}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
