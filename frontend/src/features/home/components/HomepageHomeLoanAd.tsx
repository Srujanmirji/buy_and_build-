import type { HomepageAdCampaign } from '../ads/types';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';

interface HomepageHomeLoanAdProps {
  campaign?: HomepageAdCampaign;
}

export function HomepageHomeLoanAd({ campaign }: HomepageHomeLoanAdProps) {
  if (!campaign || !campaign.active) return null;

  return (
    <section
      role="region"
      aria-label={`Home Loan Advertisement by ${campaign.advertiserName}`}
      className="my-6 bg-gradient-to-r from-brand-ink via-teal-900 to-slate-950 rounded-2xl p-6 text-white shadow-sm border border-emerald-950"
      data-testid="homepage-home-loan-ad"
    >
      <div className="flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-2 text-left flex-1">
          <div className="flex items-center gap-2">
            <Badge
              variant="secondary"
              shape="pill"
              className="bg-amber-400 text-brand-ink text-[9px] uppercase font-black"
            >
              {campaign.disclosureLabel}
            </Badge>
            <span className="text-xs font-bold text-emerald-200">{campaign.advertiserName}</span>
          </div>

          <h4 className="font-heading font-black text-lg md:text-xl text-white leading-snug">
            {campaign.headline}
          </h4>

          {campaign.supportingText && (
            <p className="text-xs md:text-sm text-emerald-100/80 font-medium max-w-2xl leading-relaxed">
              {campaign.supportingText}
            </p>
          )}
        </div>

        <a
          href={campaign.destination}
          className="w-full md:w-auto no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-amber-400"
        >
          <Button
            variant="primary"
            size="sm"
            className="w-full md:w-auto bg-amber-400 hover:bg-amber-500 text-brand-ink font-black text-xs px-6 py-3 border-none"
          >
            {campaign.ctaLabel || 'Learn More'} →
          </Button>
        </a>
      </div>
    </section>
  );
}
