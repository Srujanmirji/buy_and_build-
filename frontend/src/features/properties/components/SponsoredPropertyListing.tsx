import type { PropertyAdCampaign } from '../ads/types';

/**
 * A paid listing placement, shown among the organic results.
 *
 * Extracted unchanged from the page when the results became data-driven. Two
 * rules it exists to keep: the disclosure is always visible, and the caller
 * places this after at least one organic result so an advertiser can never buy
 * the top of the page.
 *
 * The figures shown are the campaign's own copy, not a listing in our database
 * — this is an advertisement for someone else's project.
 */
interface SponsoredPropertyListingProps {
  campaign: PropertyAdCampaign;
}

export function SponsoredPropertyListing({ campaign }: SponsoredPropertyListingProps) {
  if (!campaign.active) return null;

  return (
    <div
      data-testid="sponsored-property-listing"
      className="bg-white rounded-2xl border border-amber-300/80 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12 hover:shadow-md transition-shadow"
    >
      <div className="md:col-span-5 relative h-64 md:h-full bg-slate-100 min-h-[240px]">
        {campaign.image && (
          <img src={campaign.image} alt={campaign.headline} className="w-full h-full object-cover" />
        )}
        <div className="absolute top-3 left-3 flex flex-col gap-1.5">
          <span className="bg-amber-400 text-brand-ink text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
            <span aria-hidden="true">⚡</span>
            <span>{campaign.disclosureLabel} Listing</span>
          </span>
        </div>
      </div>

      <div className="md:col-span-7 p-6 flex flex-col justify-between space-y-4 text-left">
        <div>
          <span className="text-[10px] font-black text-amber-900 bg-amber-100 px-2 py-0.5 rounded uppercase tracking-wider block w-fit mb-1">
            Sponsored by {campaign.advertiserName}
          </span>
          <h3 className="font-heading font-extrabold text-xl text-slate-900">
            <a href={campaign.destination} className="transition-colors hover:text-primary">
              {campaign.headline}
            </a>
          </h3>
          {campaign.supportingText && (
            <p className="text-xs text-slate-500 font-semibold mt-1">{campaign.supportingText}</p>
          )}
        </div>

        <div className="flex items-center justify-end pt-3 border-t border-slate-100">
          <a
            href={campaign.destination}
            className="px-4 py-2 bg-brand-ink hover:bg-slate-950 text-white text-xs font-extrabold rounded-xl transition-colors shadow-sm cursor-pointer no-underline flex items-center gap-1"
          >
            <span>Explore Project</span>
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>
    </div>
  );
}
