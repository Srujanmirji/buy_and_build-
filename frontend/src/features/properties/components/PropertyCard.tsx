import { Link } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { availabilityLabel, estimateEmi } from '../../../lib/emi';
import { formatArea, formatINR, formatPropertyPrice } from '../../../lib/formatters';

/**
 * One listing on the marketplace.
 *
 * Extracted from the three hand-written cards this page used to render. Those
 * showed two specific properties above the text "Showing 1,245 listings", so
 * every filter on the page was decoration — there was no list to filter.
 */
interface PropertyCardProps {
  listing: PublicListing;
}

/** A listing with no photo yet still belongs on the page. */
const FURNISHING_LABEL: Record<string, string> = {
  unfurnished: 'Unfurnished',
  semi_furnished: 'Semi-furnished',
  fully_furnished: 'Furnished',
};

const PLACEHOLDER_BY_TYPE: Record<string, string> = {
  apartment: '🏢',
  villa: '🏡',
  plot: '🌾',
  commercial_office: '🏬',
  commercial_shop: '🏪',
  warehouse: '🏭',
  industrial: '🏗️',
  agricultural: '🌱',
};

export function PropertyCard({ listing }: PropertyCardProps) {
  const href = `/properties/${listing.listingCode}`;
  const isSale = listing.purpose === 'sale';
  const pricePaise = isSale ? listing.salePricePaise : listing.monthlyRentPaise;
  /**
   * A buyer and a tenant ask different questions, so the card answers each.
   * A sale is weighed by its rate and what it costs a month to own; a rental
   * by what it costs to move in and when. Rent per square foot — which this
   * card used to show for rentals too — answers neither.
   */
  const perSqft =
    isSale && listing.builtUpAreaSqft && pricePaise
      ? Math.round(pricePaise / 100 / listing.builtUpAreaSqft)
      : null;
  const emi = isSale ? estimateEmi(pricePaise, listing.propertyType) : null;
  const available = isSale ? null : availabilityLabel(listing.availableFrom);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12 hover:shadow-md transition-shadow">
      <div className="md:col-span-5 relative h-64 md:h-full bg-slate-100 min-h-[240px]">
        <Link to={href} aria-label={`View ${listing.title} details`} className="block h-full">
          {listing.coverImageUrl ? (
            <img
              src={listing.coverImageUrl}
              alt={listing.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-slate-100 text-5xl">
              <span aria-hidden="true">{PLACEHOLDER_BY_TYPE[listing.propertyType] ?? '🏠'}</span>
            </div>
          )}
        </Link>

        <div className="absolute top-3 left-3 flex flex-col gap-1.5">
          <span className="bg-amber-400 text-brand-ink text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
            <span aria-hidden="true">🏷️</span>
            <span>{listing.purpose === 'sale' ? 'For sale' : 'For rent'}</span>
          </span>
          {listing.isVerified && (
            <span className="bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
              <span aria-hidden="true">✓</span>
              <span>Verified Listing</span>
            </span>
          )}
        </div>
      </div>

      <div className="md:col-span-7 p-6 flex flex-col justify-between space-y-4">
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-heading font-extrabold text-xl text-slate-900">
                <Link to={href} className="transition-colors hover:text-primary">
                  {listing.title}
                </Link>
              </h3>
              <p className="text-xs text-slate-500 font-semibold mt-1">
                📍 {listing.localityPublic}, {listing.city}
                {listing.pincode ? ` — ${listing.pincode}` : ''}
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-2xl font-black font-heading text-brand-ink block">
                {pricePaise ? formatPropertyPrice(pricePaise) : 'Price on request'}
                {!isSale && pricePaise ? (
                  <span className="text-sm font-bold text-slate-600"> /month</span>
                ) : null}
              </span>
              {perSqft !== null && (
                <span className="text-xs text-slate-600 font-bold block">
                  ₹{perSqft.toLocaleString('en-IN')} / sq.ft
                </span>
              )}
              {/* "Est." on the card, and the assumptions on the listing page:
                  this is arithmetic, not a lender's offer. */}
              {emi && (
                <span className="text-xs text-slate-600 font-bold block mt-0.5">
                  Est. EMI {formatINR(emi.emiPaise)}/mo
                </span>
              )}
              {!isSale && listing.securityDepositPaise ? (
                <span className="text-xs text-slate-600 font-bold block">
                  Deposit {formatPropertyPrice(listing.securityDepositPaise)}
                </span>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-slate-100 bg-slate-50/80 p-3 rounded-xl text-center">
            {isSale ? (
              <>
                <Fact label="Type" value={listing.propertyType.replace(/_/g, ' ')} />
                <Fact
                  label="Built-up"
                  value={listing.builtUpAreaSqft ? formatArea(listing.builtUpAreaSqft) : '—'}
                />
                <Fact
                  label="Bedrooms"
                  value={listing.bedrooms == null ? '—' : `${listing.bedrooms} BHK`}
                />
              </>
            ) : (
              <>
                <Fact
                  label="Bedrooms"
                  value={listing.bedrooms == null ? '—' : `${listing.bedrooms} BHK`}
                />
                <Fact
                  label="Furnishing"
                  value={listing.furnishing ? (FURNISHING_LABEL[listing.furnishing] ?? '—') : '—'}
                />
                <Fact label="Available" value={available ?? '—'} />
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            {listing.listingCode}
          </span>

          <div className="flex items-center gap-2">
            <Link
              to={href}
              className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              View Details
            </Link>
            {/*
              Goes to the listing rather than revealing a number inline: the
              public search endpoint carries no contact details by design, and
              a button that appeared to unlock one would be showing a phone
              number that was never sent.
            */}
            <Link
              to={`${href}#contact`}
              className="px-4 py-2 bg-brand-ink hover:bg-slate-950 text-white text-xs font-extrabold rounded-xl transition-colors shadow-sm cursor-pointer"
            >
              Contact Seller
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-[10px] font-bold text-slate-400 uppercase block">{label}</span>
      <span className="text-xs font-black text-slate-800 block mt-0.5 capitalize">{value}</span>
    </div>
  );
}
