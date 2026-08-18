import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import type { PublicProvider } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { zProblem, zPublicProvider } from '@buybuild/contracts/schemas';

/**
 * One provider's page.
 *
 * The directory used to open a modal populated from a fixture, so clicking any
 * card showed the same person. Each provider now has an address of its own,
 * which is also what makes a provider shareable and indexable.
 */
async function fetchProvider(listingCode: string): Promise<PublicProvider | null> {
  const response = await fetch(`/v1/providers/${encodeURIComponent(listingCode)}`);
  if (response.status === 404) return null;

  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const problem = zProblem.safeParse(json);
    throw new Error(
      problem.success ? (problem.data.detail ?? problem.data.title) : 'Could not load the provider.',
    );
  }

  const parsed = zPublicProvider.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export function ProviderDetailPage() {
  const { providerCode } = useParams();
  const [provider, setProvider] = useState<PublicProvider | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!providerCode) return;

    let isCurrent = true;
    setIsLoading(true);
    fetchProvider(providerCode)
      .then((found) => {
        if (isCurrent) setProvider(found);
      })
      .catch(() => {
        if (isCurrent) setProvider(null);
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [providerCode]);

  useEffect(() => {
    if (provider) document.title = `${provider.businessName} — Buy N Build`;
  }, [provider]);

  if (isLoading) {
    return (
      <div
        role="status"
        className="bg-surface min-h-screen py-24 text-center text-sm font-bold text-on-surface-variant"
      >
        Loading provider…
      </div>
    );
  }

  if (!provider) return <Navigate to="/services" replace />;

  return (
    <div className="bg-surface min-h-screen" data-testid="provider-detail-page">
      <div className="max-w-container-max mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Link to="/services" className="text-xs font-bold text-on-surface-variant hover:underline">
          ← Back to services
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4 mt-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                {provider.listingCode}
              </span>
              {provider.isVerified && (
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Verified
                </span>
              )}
            </div>
            <h1 className="font-heading font-black text-2xl sm:text-3xl text-on-surface mt-2">
              {provider.businessName}
            </h1>
            <p className="text-sm text-on-surface-variant font-semibold mt-1">
              📍 {provider.locality}, {provider.city}
              {provider.pincode ? ` — ${provider.pincode}` : ''}
            </p>
          </div>

          {provider.averageRating !== null && provider.averageRating !== undefined && (
            <div className="text-right shrink-0">
              <span className="font-heading font-black text-3xl text-on-surface block">
                {provider.averageRating.toFixed(1)}★
              </span>
              <span className="text-xs text-on-surface-variant font-bold">
                {provider.ratingCount} ratings
              </span>
            </div>
          )}
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-6">
          <Fact label="Trade" value={provider.category.replace(/_/g, ' ')} />
          <Fact label="Experience" value={`${provider.experienceYears} years`} />
          <Fact label="Projects" value={`${provider.projectsCompleted}`} />
        </dl>

        {provider.about && (
          <Card padding="none" className="p-5 mt-6">
            <h2 className="font-heading font-black text-base text-on-surface">About</h2>
            <p className="text-sm text-on-surface-variant mt-2 leading-relaxed whitespace-pre-line">
              {provider.about}
            </p>
          </Card>
        )}

        <Card padding="none" className="p-5 mt-6" id="contact">
          <h2 className="font-heading font-black text-base text-on-surface">
            Contact this provider
          </h2>
          <p className="text-sm text-on-surface-variant mt-1 leading-relaxed">
            Contact details are shown to signed-in buyers, and each reveal counts against your
            monthly allowance.
          </p>
          <Link
            to={`/auth?redirect=${encodeURIComponent(`/services/${provider.listingCode}#contact`)}`}
            className="inline-block mt-3 px-5 py-2.5 bg-brand-ink hover:bg-slate-950 text-white text-xs font-extrabold rounded-xl transition-colors no-underline"
          >
            Sign in to see contact details
          </Link>
        </Card>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-outline-variant p-3">
      <dt className="text-[10px] font-bold text-on-surface-variant uppercase">{label}</dt>
      <dd className="text-sm font-black text-on-surface mt-0.5 capitalize">{value}</dd>
    </div>
  );
}
