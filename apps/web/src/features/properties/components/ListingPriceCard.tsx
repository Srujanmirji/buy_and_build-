import type { PublicListing } from '@buybuild/contracts/types';
import { formatINR, formatPropertyPrice } from '@buybuild/utils/formatters';
import {
  EMI_ASSUMED_ANNUAL_RATE_PERCENT,
  EMI_ASSUMED_YEARS,
  availabilityLabel,
  estimateEmi,
} from '../../../shared/lib/emi';
import { RevealContactCard } from '../../../shared/components/RevealContactCard';
import { ShortlistButton } from '../../../shared/components/ShortlistButton';
import { ratePerSqft } from '../listing-facts';

const LISTED_BY: Record<string, string> = { owner: 'Owner', agent: 'Agent', builder: 'Builder' };

/** "31 Oct 2026", the same on the server and in the browser. */
function postedOn(iso: string | null | undefined): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

/**
 * What a buyer decides on, kept beside the listing as they scroll: the price
 * in the terms that matter for a sale or a rental, saving it, and contact.
 */
export function ListingPriceCard({ listing }: { listing: PublicListing }) {
  const isSale = listing.purpose === 'sale';
  const pricePaise = isSale ? listing.salePricePaise : listing.monthlyRentPaise;
  const perSqft = ratePerSqft(listing);
  const emi = isSale ? estimateEmi(pricePaise, listing.propertyType) : null;
  const available = isSale ? null : availabilityLabel(listing.availableFrom);
  const listedBy = listing.listedBy ? LISTED_BY[listing.listedBy] : null;
  const posted = postedOn(listing.publishedAt);

  return (
    <>
      <section
        aria-label="Price"
        className="rounded-2xl border border-outline-variant bg-white p-5 shadow-sm"
      >
        <p className="font-heading font-black text-3xl text-on-surface tabular-nums">
          {pricePaise ? formatPropertyPrice(pricePaise) : 'Price on request'}
          {!isSale && pricePaise ? (
            <span className="text-base font-bold text-on-surface-variant"> /month</span>
          ) : null}
        </p>
        {pricePaise && listing.isPriceNegotiable ? (
          <p className="text-xs font-bold text-on-surface-variant mt-0.5">Negotiable</p>
        ) : null}

        {/* What it costs, in the terms each reader thinks in: a buyer in rate
            and monthly outgoings, a tenant in move-in money and dates. Only
            what the poster gave; nothing is filled in. */}
        {isSale
          ? (perSqft !== null || emi) && (
              <div className="mt-4">
                <h2 className="text-sm font-black text-on-surface">What it costs</h2>
                <dl className="mt-1">
                  {perSqft !== null && <Row label="Price per sq ft" value={`₹${perSqft.toLocaleString('en-IN')}`} />}
                  {emi && <Row label="Estimated EMI" value={`${formatINR(emi.emiPaise)}/month`} />}
                </dl>
                {emi && (
                  <p className="text-xs text-on-surface-variant mt-2 leading-relaxed">
                    An estimate, not a loan offer: a {formatPropertyPrice(emi.loanPaise)} loan —{' '}
                    {Math.round(emi.loanToValue * 100)}% of the price, the most the RBI lets a bank
                    lend on a home at this price — at {EMI_ASSUMED_ANNUAL_RATE_PERCENT}% a year over{' '}
                    {EMI_ASSUMED_YEARS} years. Your lender’s rate decides the real figure.
                  </p>
                )}
              </div>
            )
          : (listing.securityDepositPaise || listing.maintenancePaise || available) && (
              <div className="mt-4">
                <h2 className="text-sm font-black text-on-surface">Moving in</h2>
                <dl className="mt-1">
                  {listing.securityDepositPaise ? (
                    <Row label="Deposit" value={formatPropertyPrice(listing.securityDepositPaise)} />
                  ) : null}
                  {listing.maintenancePaise ? (
                    <Row label="Maintenance" value={`${formatINR(listing.maintenancePaise)}/month`} />
                  ) : null}
                  {available && <Row label="Available" value={available} />}
                </dl>
              </div>
            )}

        {listing.isAvailable && (
          <div className="mt-4">
            <ShortlistButton listingCode={listing.listingCode} title={listing.title} variant="inline" />
          </div>
        )}

        {(listedBy || posted) && (
          <p className="mt-4 text-xs text-on-surface-variant">
            {[listedBy && `Listed by ${listedBy.toLowerCase()}`, posted && `posted ${posted}`]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
      </section>

      {listing.isAvailable && (
        <RevealContactCard
          subjectType="listing"
          subjectCode={listing.listingCode}
          redirectTo={`/properties/${listing.listingCode}#contact`}
          heading="Contact the seller"
          signInPrompt={`Sign in to see the ${listing.listedBy ?? 'seller'}'s number`}
          sharesWith={listing.listedBy ?? 'seller'}
        />
      )}
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2 border-b border-outline-variant last:border-b-0">
      <dt className="text-sm text-on-surface-variant">{label}</dt>
      <dd className="text-sm font-bold text-on-surface tabular-nums text-right">{value}</dd>
    </div>
  );
}
