import type { PropertyAdCampaign } from '../ads/types';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';

interface PropertySidebarAdProps {
  campaign?: PropertyAdCampaign;
  className?: string;
}

export function PropertySidebarAd({ campaign, className = '' }: PropertySidebarAdProps) {
  if (!campaign || !campaign.active) return null;

  return (
    <aside
      role="region"
      aria-label={`Advertisement: ${campaign.advertiserName}`}
      className={`bg-white rounded-2xl border border-slate-200/90 p-5 shadow-sm space-y-4 ${className}`}
      data-testid="property-sidebar-ad"
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Badge variant="secondary" shape="pill" className="text-[9px] uppercase font-extrabold">
            {campaign.disclosureLabel}
          </Badge>
          <span className="text-xs font-bold text-slate-700">{campaign.advertiserName}</span>
        </div>
      </div>

      {campaign.image && (
        <div className="h-32 w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200/60 relative">
          <img
            src={campaign.image}
            alt={campaign.headline}
            className="w-full h-full object-cover"
            width={280}
            height={128}
          />
        </div>
      )}

      <div className="space-y-1.5 text-left">
        <h4 className="font-heading font-black text-sm text-slate-900 leading-snug">
          {campaign.headline}
        </h4>
        {campaign.supportingText && (
          <p className="text-xs text-slate-500 font-medium leading-relaxed">
            {campaign.supportingText}
          </p>
        )}
      </div>

      <a
        href={campaign.destination}
        className="block no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary-container"
      >
        <Button variant="primary" size="sm" className="w-full text-xs font-bold py-2.5">
          Apply Now →
        </Button>
      </a>
    </aside>
  );
}
