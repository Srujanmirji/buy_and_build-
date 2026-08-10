import type { AdCampaign } from '../ads/types';
import { Badge } from '@buybuild/ui/Badge';

interface FeaturedBrandsProps {
  campaigns: AdCampaign[];
}

export function FeaturedBrands({ campaigns }: FeaturedBrandsProps) {
  const activeCampaigns = campaigns.filter((c) => c.isActive);

  if (activeCampaigns.length === 0) return null;

  return (
    <section
      role="region"
      aria-label="Featured partner brands and offers"
      className="my-10 max-w-7xl mx-auto px-4 md:px-8 space-y-4"
      data-testid="featured-brands-section"
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-heading font-black text-lg md:text-xl text-on-surface tracking-tight">
            Offers from Our Partners
          </h2>
          <p className="text-xs text-on-surface-variant font-medium mt-0.5">
            Verified manufacturer brands with direct site delivery guarantees.
          </p>
        </div>
        <Badge variant="secondary" shape="pill" className="text-[10px] uppercase font-bold">
          Sponsored Partners
        </Badge>
      </div>

      {/* Horizontal Scrollable Row (CSS-only, no extra carousel libraries) */}
      <div className="flex items-center gap-4 overflow-x-auto scrollbar-none pb-2 pt-1 -mx-1 px-1">
        {activeCampaigns.map((brand) => (
          <a
            key={brand.id}
            href={brand.destinationUrl}
            className="group min-w-[220px] sm:min-w-[240px] bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-4 shadow-[0px_4px_20px_rgba(16,29,45,0.04)] hover:shadow-[0px_8px_30px_rgba(16,29,45,0.08)] hover:border-primary-container/40 transition-all flex flex-col justify-between space-y-3 no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary-container shrink-0"
          >
            <div className="flex items-center justify-between">
              <Badge variant="secondary" shape="pill" className="text-[9px] font-bold uppercase">
                {brand.label}
              </Badge>
              <span className="text-[10px] font-bold text-on-surface-variant">
                {brand.advertiserName}
              </span>
            </div>

            {brand.imageUrl && (
              <div className="h-28 w-full rounded-xl bg-surface-container-low overflow-hidden flex items-center justify-center p-2 border border-outline-variant/20">
                <img
                  src={brand.imageUrl}
                  alt={brand.headline}
                  className="max-h-24 object-contain group-hover:scale-105 transition-transform duration-300"
                  width={200}
                  height={96}
                />
              </div>
            )}

            <div className="space-y-1 text-left">
              <h3 className="font-heading font-black text-sm text-on-surface leading-tight group-hover:text-primary-container transition-colors line-clamp-1">
                {brand.headline}
              </h3>
              {brand.description && (
                <p className="text-xs text-on-surface-variant font-medium line-clamp-2">
                  {brand.description}
                </p>
              )}
            </div>

            <div className="text-xs font-bold text-primary-container pt-1 border-t border-outline-variant/20 flex items-center justify-between">
              <span>{brand.ctaText}</span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
