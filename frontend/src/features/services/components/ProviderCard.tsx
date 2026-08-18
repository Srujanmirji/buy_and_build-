import { Link } from 'react-router';
import type { PublicProvider } from '@buybuild/contracts/types';

/**
 * One provider in the directory.
 *
 * Extracted from the three hand-written cards this page used to render. Those
 * showed the same two people whatever you searched for, and one of them
 * displayed a masked phone number — `+91 98••• ••210` — that belonged to
 * nobody. The public API sends no contact details at all, so the card offers a
 * way to ask for them rather than pretending to half-show one.
 */
interface ProviderCardProps {
  provider: PublicProvider;
}

const CATEGORY_LABEL: Record<string, string> = {
  architects: 'Architect',
  plumbers: 'Plumber',
  electricians: 'Electrician',
  contractors: 'Contractor',
};

const CATEGORY_ICON: Record<string, string> = {
  architects: '📐',
  plumbers: '🚰',
  electricians: '💡',
  contractors: '🏗️',
};

export function ProviderCard({ provider }: ProviderCardProps) {
  const href = `/services/${provider.listingCode}`;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 hover:shadow-md transition-shadow grid grid-cols-1 md:grid-cols-12 gap-5">
      <div className="md:col-span-4 relative h-48 md:h-full min-h-[180px] rounded-xl overflow-hidden bg-slate-100 flex items-center justify-center">
        <span aria-hidden="true" className="text-5xl">
          {CATEGORY_ICON[provider.category] ?? '🔧'}
        </span>
      </div>

      <div className="md:col-span-8 flex flex-col justify-between space-y-3">
        <div>
          <h3 className="font-heading font-extrabold text-xl text-slate-900">
            {provider.businessName}
          </h3>

          <div className="flex flex-wrap items-center gap-2.5 mt-1.5">
            {/*
              An unrated provider shows "New" rather than zero stars. Sending 0
              would read as "rated badly" instead of "not rated yet", which is
              an unfair thing to do to a business that just joined.
            */}
            {provider.averageRating === null || provider.averageRating === undefined ? (
              <span className="bg-slate-200 text-slate-700 text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-wider">
                New
              </span>
            ) : (
              <>
                <span className="bg-emerald-700 text-white text-xs font-black px-2 py-0.5 rounded flex items-center gap-1">
                  <span>{provider.averageRating.toFixed(1)}</span>
                  <span aria-hidden="true">★</span>
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  {provider.ratingCount} {provider.ratingCount === 1 ? 'rating' : 'ratings'}
                </span>
              </>
            )}

            {provider.isVerified && (
              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                <span aria-hidden="true">✓</span>
                <span>Verified</span>
              </span>
            )}
          </div>

          <p className="text-xs text-slate-500 font-medium mt-2">
            📍 {provider.locality}, {provider.city}
          </p>

          <div className="flex flex-wrap gap-1.5 mt-3">
            <Fact>{CATEGORY_LABEL[provider.category] ?? provider.category}</Fact>
            <Fact>{provider.experienceYears} yrs experience</Fact>
            <Fact>{provider.projectsCompleted} projects</Fact>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
          {/*
            Goes to the provider's page rather than revealing a number inline:
            the directory endpoint carries no contact details, so a button that
            appeared to unlock one would be showing a number never sent.
          */}
          <Link
            to={`${href}#contact`}
            className="px-5 py-2 bg-brand-ink hover:bg-slate-950 text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer no-underline"
          >
            Contact Provider
          </Link>

          <Link
            to={href}
            className="text-xs text-brand-ink font-bold hover:underline ml-auto cursor-pointer"
          >
            View Provider Profile &amp; Portfolio →
          </Link>
        </div>
      </div>
    </div>
  );
}

function Fact({ children }: { children: React.ReactNode }) {
  return (
    <span className="bg-slate-100 text-slate-700 text-[11px] font-semibold px-2.5 py-1 rounded-md border border-slate-200/60">
      {children}
    </span>
  );
}
