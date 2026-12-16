import type { ReactNode } from 'react';
import { MarketplaceIcon, type MarketplaceIconName } from '../../../shared/components/MarketplaceIcon';
import type { ListingFact } from '../listing-facts';

export function DetailSection({
  id,
  icon,
  title,
  children,
}: {
  id: string;
  icon: MarketplaceIconName;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="property-detail-card property-detail-section">
      <h2 id={`${id}-title`}>
        <span aria-hidden="true">
          <MarketplaceIcon name={icon} className="h-4 w-4" />
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** A run of facts as a description list. */
export function FactList({ facts, className = '' }: { facts: ListingFact[]; className?: string }) {
  return (
    <dl className={`property-facts ${className}`.trim()}>
      {facts.map((fact) => (
        <Fact key={fact.label} label={fact.label} value={fact.value} />
      ))}
    </dl>
  );
}
