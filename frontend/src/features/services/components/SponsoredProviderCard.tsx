import type { ServiceAdCampaign } from '../ads/types';

/**
 * A paid provider placement, shown among the organic directory results.
 *
 * Extracted unchanged in intent when the directory became data-driven. The
 * caller places it after at least one organic result so an advertiser cannot
 * buy the top of the page, and the disclosure is always visible.
 */
interface SponsoredProviderCardProps {
  campaign: ServiceAdCampaign;
}

export function SponsoredProviderCard({ campaign }: SponsoredProviderCardProps) {
  if (!campaign.active) return null;

  return (
    <div
      data-testid="sponsored-provider-card"
      className="bg-white rounded-2xl border border-amber-300/80 shadow-sm p-5 hover:shadow-md transition-shadow grid grid-cols-1 md:grid-cols-12 gap-5"
    >
      <div className="md:col-span-4 relative h-48 md:h-full min-h-[180px] rounded-xl overflow-hidden bg-slate-100">
        {campaign.image && (
          <img src={campaign.image} alt={campaign.headline} className="w-full h-full object-cover" />
        )}
        <span className="absolute top-2.5 left-2.5 bg-amber-400 text-brand-ink text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm">
          {campaign.disclosureLabel}
        </span>
      </div>

      <div className="md:col-span-8 flex flex-col justify-between space-y-3">
        <div>
          <span className="text-[10px] font-black text-amber-900 bg-amber-100 px-2 py-0.5 rounded uppercase tracking-wider block w-fit mb-1">
            Sponsored by {campaign.advertiserName}
          </span>
          <h3 className="font-heading font-extrabold text-xl text-slate-900">{campaign.headline}</h3>
          {campaign.supportingText && (
            <p className="text-xs text-slate-500 font-medium mt-1.5">{campaign.supportingText}</p>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
          <a
            href={campaign.destination}
            className="px-5 py-2 bg-brand-ink hover:bg-slate-950 text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer no-underline"
          >
            Learn more →
          </a>
        </div>
      </div>
    </div>
  );
}
