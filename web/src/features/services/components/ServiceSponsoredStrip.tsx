import type { ServiceAdCampaign } from '../ads/types';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';

interface ServiceSponsoredStripProps {
  campaigns: ServiceAdCampaign[];
  onSelectCampaign?: (campaign: ServiceAdCampaign) => void;
}

export function ServiceSponsoredStrip({ campaigns, onSelectCampaign }: ServiceSponsoredStripProps) {
  const activeCampaigns = campaigns.filter((c) => c.active);
  if (activeCampaigns.length === 0) return null;

  return (
    <section
      role="region"
      aria-label="Featured & Sponsored Trade Specialists"
      className="max-w-7xl mx-auto px-4 md:px-8 pt-8"
      data-testid="service-sponsored-strip"
    >
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-heading font-extrabold text-sm text-slate-700 uppercase tracking-wider flex items-center gap-2">
          <span>⭐</span>
          <span>Featured &amp; Sponsored Trade Specialists</span>
        </h3>
      </div>

      <div className="flex md:grid md:grid-cols-3 gap-4 overflow-x-auto snap-x snap-mandatory scrollbar-none pb-2">
        {activeCampaigns.slice(0, 3).map((campaign) => (
          <div
            key={campaign.id}
            className="snap-start shrink-0 w-[85vw] sm:w-[320px] md:w-auto bg-white rounded-2xl border border-amber-300/80 shadow-xs p-5 flex flex-col justify-between hover:shadow-md transition-all space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="secondary" shape="pill" className="text-[10px] uppercase font-bold">
                  {campaign.disclosureLabel}
                </Badge>
                {campaign.category && (
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    {campaign.category}
                  </span>
                )}
              </div>

              <div className="flex items-start gap-3">
                {campaign.image && (
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                    <img
                      src={campaign.image}
                      alt={campaign.advertiserName}
                      className="w-full h-full object-cover"
                      width={48}
                      height={48}
                    />
                  </div>
                )}
                <div>
                  <h4 className="font-heading font-extrabold text-base text-slate-900 leading-snug">
                    {campaign.advertiserName}
                  </h4>
                  <p className="text-xs text-slate-500 font-semibold line-clamp-2 mt-0.5">
                    {campaign.headline}
                  </p>
                </div>
              </div>

              {campaign.supportingText && (
                <p className="text-xs text-slate-600 font-medium line-clamp-2 leading-relaxed">
                  {campaign.supportingText}
                </p>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <Button
                variant="primary"
                size="sm"
                onClick={() => onSelectCampaign?.(campaign)}
                className="w-full text-xs font-bold py-2 justify-center"
              >
                View Profile →
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
