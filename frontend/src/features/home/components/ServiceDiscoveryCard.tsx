import { useState } from 'react';
import { Link } from 'react-router';
import { ContactPanel, type ContactState } from '@buybuild/ui/ContactPanel';
import type { FeaturedService } from '../types';
import { MarketplaceImage } from './MarketplaceImage';
import { MarketplaceIcon } from './MarketplaceIcon';

export function ServiceDiscoveryCard({
  item,
  onReveal,
  pending,
}: {
  item: FeaturedService;
  onReveal: (apply: (state: ContactState) => void) => void;
  pending: boolean;
}) {
  const [contact, setContact] = useState(item.contactState);
  return (
    <article className="discovery-card discovery-service">
      <Link
        className="discovery-service-photo"
        to={`/services/${encodeURIComponent(item.id)}`}
        aria-label={`View ${item.name}`}
      >
        <MarketplaceImage
          src={
            item.imageUrl ??
            (item.category === 'Architect'
              ? '/buildright_architects.jpg'
              : item.category === 'Electrician'
                ? '/ramesh_electrician.jpg'
                : item.category === 'Contractor'
                  ? '/trade_contractor_banner.jpg'
                  : '/electrical_plumbing_works.jpg')
          }
          alt={item.imageUrl ? item.name : `${item.category} service illustration`}
          kind="tool"
        />
        {!item.imageUrl && (
          <span className="discovery-illustration-label">Service illustration</span>
        )}
      </Link>
      <div className="discovery-card-body">
        <p className="discovery-brand">{item.category}</p>
        <h3>
          <Link to={`/services/${encodeURIComponent(item.id)}`}>{item.name}</Link>
        </h3>
        <p className="discovery-location">
          <MarketplaceIcon name="pin" />
          {item.locality}, {item.city}
        </p>
        <div className="discovery-facts">
          {item.isVerified && (
            <span>
              <MarketplaceIcon name="check" />
              Verified
            </span>
          )}
        </div>
        {item.ratingCount > 0 && (
          <p className="discovery-rating">
            <MarketplaceIcon name="star" />
            {(item.ratingSum / item.ratingCount).toFixed(1)} / 5{' '}
            <span>({item.ratingCount} reviews)</span>
          </p>
        )}
      </div>
      <div className="discovery-contact" aria-busy={pending}>
        <ContactPanel
          variant="compact"
          isRevealing={pending}
          contactState={contact}
          ownerName={item.ownerName}
          ownerRole="Service Provider"
          onReveal={() => {
            if (!pending) onReveal(setContact);
          }}
        />
      </div>
    </article>
  );
}
