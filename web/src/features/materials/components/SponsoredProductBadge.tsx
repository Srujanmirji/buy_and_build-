import { Badge } from '@buybuild/ui/Badge';

interface SponsoredProductBadgeProps {
  label?: string;
  advertiserName?: string;
}

export function SponsoredProductBadge({
  label = 'Sponsored',
  advertiserName,
}: SponsoredProductBadgeProps) {
  return (
    <div
      className="inline-flex items-center gap-1.5"
      data-testid="sponsored-product-badge"
      aria-label={`${label} product ad${advertiserName ? ` from ${advertiserName}` : ''}`}
    >
      <Badge
        variant="secondary"
        shape="pill"
        className="bg-amber-100 text-amber-900 border-amber-300 font-extrabold text-[10px] uppercase tracking-wider px-2 py-0.5"
      >
        <span>⚡</span>
        <span>{label}</span>
      </Badge>
    </div>
  );
}
