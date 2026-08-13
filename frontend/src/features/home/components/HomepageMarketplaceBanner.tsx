import type { HomepageAdCampaign } from '../ads/types';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';

interface HomepageMarketplaceBannerProps {
  campaign?: HomepageAdCampaign;
}

export function HomepageMarketplaceBanner({ campaign }: HomepageMarketplaceBannerProps) {
  if (!campaign || !campaign.active) return null;

  return (
    <section
      role="region"
      aria-label={`Advertisement: ${campaign.advertiserName}`}
      className="my-8 max-w-7xl mx-auto px-4 md:px-8"
      data-testid="homepage-marketplace-banner"
    >
      <a
        href={campaign.destination}
        className="group block bg-gradient-to-r from-amber-500/10 via-amber-400/5 to-surface-container-lowest rounded-2xl border border-amber-300/80 p-6 shadow-card hover:shadow-card-hover transition-all no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary-container"
      >
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 flex-1 text-left">
            <div className="flex items-center gap-2">
              <Badge variant="secondary" shape="pill" className="text-[10px] uppercase font-bold">
                {campaign.disclosureLabel}
              </Badge>
              <span className="text-xs font-bold text-slate-600">{campaign.advertiserName}</span>
            </div>

            <h3 className="font-heading font-black text-lg md:text-xl text-slate-900 leading-snug group-hover:text-brand-ink transition-colors">
              {campaign.headline}
            </h3>

            {campaign.supportingText && (
              <p className="text-xs md:text-sm text-slate-600 font-medium max-w-2xl leading-relaxed">
                {campaign.supportingText}
              </p>
            )}

            <div className="pt-2">
              <Button
                variant="primary"
                size="sm"
                className="pointer-events-none text-xs font-bold px-4 py-2"
              >
                {campaign.ctaLabel || 'Shop Now'} →
              </Button>
            </div>
          </div>

          {campaign.image && (
            <div className="w-full md:w-80 h-44 shrink-0 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 relative">
              <img
                src={campaign.image}
                alt={`${campaign.advertiserName} promo`}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                width={320}
                height={176}
              />
            </div>
          )}
        </div>
      </a>
    </section>
  );
}
