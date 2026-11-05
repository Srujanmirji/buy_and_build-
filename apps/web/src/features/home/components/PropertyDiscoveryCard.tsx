import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { FeaturedProperty } from '../types';
import { formatPropertyPrice, formatArea } from '@buybuild/utils/formatters';
import { MarketplaceImage } from './MarketplaceImage';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { photoAt } from '../../../shared/lib/photo-size';

function readSaved(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem('buybuild_saved_properties_v1') ?? '[]');
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * One property on the homepage: photo, what it is, where, and the price.
 *
 * Contact lives on the listing's own page, behind sign-in and the monthly
 * allowance. A carousel card is for deciding whether to look closer.
 */
export function PropertyDiscoveryCard({ item }: { item: FeaturedProperty }) {
  // Read after hydration, not during render: the server cannot see
  // localStorage, so asking there would send every card out unsaved and then
  // flip the ones that were.
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSaved(readSaved().includes(item.id));
  }, [item.id]);
  const [saveMessage, setSaveMessage] = useState('');
  return (
    <article className="discovery-card">
      <div className="discovery-card-photo">
        <Link to={item.href} aria-label={`View ${item.title}`}>
          <MarketplaceImage src={photoAt(item.imageUrl, 480)} alt={item.title} />
        </Link>
        <span className="discovery-photo-badge">{item.badge}</span>
        {/* Saving a stand-in listing would save nothing anyone can come back to. */}
        {!item.isSample && (
        <button
          type="button"
          className="discovery-save"
          aria-label={`Save ${item.title}`}
          aria-pressed={saved}
          onClick={() => {
            try {
              const next = saved
                ? readSaved().filter((id) => id !== item.id)
                : [...new Set([...readSaved(), item.id])];
              localStorage.setItem('buybuild_saved_properties_v1', JSON.stringify(next));
              setSaved(!saved);
              setSaveMessage(
                saved
                  ? 'Removed from saved properties on this device.'
                  : 'Property saved on this device.',
              );
            } catch {
              setSaveMessage('Your browser could not save this property.');
            }
          }}
        >
          <MarketplaceIcon name="heart" />
        </button>
        )}
      </div>
      <div className="discovery-card-body">
        <h3>
          <Link to={item.href}>{item.title}</Link>
        </h3>
        <p className="discovery-location">
          <MarketplaceIcon name="pin" />
          {item.locality}, {item.city}
        </p>
        <div className="discovery-price-row">
          <p className="discovery-price">
            {item.pricePaise === null ? 'Price on request' : formatPropertyPrice(item.pricePaise)}
            {item.propertyType === 'Rent' && item.pricePaise !== null && <small> /month</small>}
          </p>
        </div>
        <div className="discovery-facts">
          {item.bedrooms != null && (
            <span>
              <MarketplaceIcon name="home" />
              {item.bedrooms} BHK
            </span>
          )}
          {item.areaSqft !== null && <span>{formatArea(item.areaSqft)}</span>}
          {item.isVerified && (
            <span>
              <MarketplaceIcon name="check" />
              Verified
            </span>
          )}
        </div>
        {item.isSample && (
          <p className="discovery-sample-note">Sample listing</p>
        )}
        <p role="status" className="marketplace-sr-only">
          {saveMessage}
        </p>
      </div>
    </article>
  );
}
