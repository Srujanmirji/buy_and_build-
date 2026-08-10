import type { HomepageAdCampaign } from '../ads/types';
import { Badge } from '@buybuild/ui/Badge';

interface HomepageFeaturedPartnersProps {
  campaigns: HomepageAdCampaign[];
}

export function HomepageFeaturedPartners({ campaigns }: HomepageFeaturedPartnersProps) {
  const activePartners = campaigns.filter((c) => c.active);
  if (activePartners.length === 0) return null;

  return (
    <section
      role="region"
      aria-label="Featured & Sponsored Brand Partners"
      className="py-12 px-4 md:px-8 bg-slate-50 border-t border-slate-200"
      data-testid="homepage-featured-partners"
    >
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Badge variant="secondary" shape="pill" className="text-[10px] uppercase font-black">
              Sponsored
            </Badge>
            <h3 className="font-heading font-extrabold text-lg text-slate-900">
              Featured Brand Partners
            </h3>
          </div>
          <span className="text-xs font-semibold text-slate-500 hidden sm:inline">
            Verified Industry Leaders
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {activePartners.slice(0, 4).map((partner) => (
            <a
              key={partner.id}
              href={partner.destination}
              className="group bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs hover:shadow-md transition-all flex flex-col items-center text-center space-y-3 no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary-container"
            >
              {partner.image && (
                <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/60 shrink-0">
                  <img
                    src={partner.image}
                    alt={partner.advertiserName}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    width={64}
                    height={64}
                  />
                </div>
              )}

              <div>
                <span className="text-[9px] font-black text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded uppercase tracking-wider block w-fit mx-auto mb-1">
                  {partner.disclosureLabel}
                </span>
                <h4 className="font-heading font-extrabold text-xs text-slate-900 leading-snug group-hover:text-[#053A35]">
                  {partner.advertiserName}
                </h4>
                <p className="text-[11px] text-slate-500 font-medium line-clamp-1 mt-0.5">
                  {partner.headline}
                </p>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
