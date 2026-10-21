import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

const GRID_CLASSES = {
  properties: 'discovery-grid discovery-grid-properties',
  materials: 'discovery-grid discovery-grid-materials',
  services: 'discovery-grid discovery-grid-services',
};

export function DiscoverySection({
  title,
  description,
  destination,
  kind,
  status,
  count,
  retry,
  children,
}: {
  title: string;
  description: string;
  destination: string;
  kind: 'properties' | 'materials' | 'services';
  status: 'loading' | 'error' | 'ready';
  count: number;
  retry: () => void;
  children: ReactNode;
}) {
  return (
    <section className="marketplace-section" aria-label={title}>
      <div className="marketplace-container">
        <div className="marketplace-section-heading">
          <div>
            <p className="marketplace-section-label">
              {kind === 'properties'
                ? 'Featured'
                : kind === 'materials'
                  ? 'Top materials'
                  : 'Local expertise'}
            </p>
            <h2>{title}</h2>
            <p>{description}</p>
          </div>
          <Link to={destination} className="marketplace-text-link">
            View all {kind}
            <MarketplaceIcon name="arrow" />
          </Link>
        </div>
        {status === 'loading' ? (
          <div role="status" aria-label={`Loading ${kind}`} className={GRID_CLASSES[kind]}>
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="discovery-skeleton" aria-hidden="true">
                <div />
                <span />
                <span />
              </div>
            ))}
          </div>
        ) : status === 'error' ? (
          <div className="discovery-message" role="alert">
            <MarketplaceIcon name="search" />
            <h3>We couldn’t load {kind}.</h3>
            <p>Check your connection and try again.</p>
            <button className="marketplace-button marketplace-button-outline" onClick={retry}>
              Try again
            </button>
          </div>
        ) : count === 0 ? (
          <div className="discovery-message">
            <MarketplaceIcon name="search" />
            <h3>More {kind} are on the way.</h3>
            <p>Explore the marketplace or change your location to see available options.</p>
            <Link className="marketplace-button marketplace-button-outline" to={destination}>
              Browse {kind}
              <MarketplaceIcon name="arrow" />
            </Link>
          </div>
        ) : (
          <div className={GRID_CLASSES[kind]}>{children}</div>
        )}
      </div>
    </section>
  );
}
