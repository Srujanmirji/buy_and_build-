import { Link } from 'react-router';
import type { FeaturedProperty } from '../types';
import { formatPropertyPrice, formatArea } from '@buybuild/utils/formatters';
import { MarketplaceImage } from './MarketplaceImage';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { ShortlistButton } from '../../../shared/components/ShortlistButton';
import { photoAt } from '../../../shared/lib/photo-size';

/**
 * One property on the homepage: photo, what it is, where, and the price.
 *
 * Contact lives on the listing's own page, behind sign-in and the monthly
 * allowance. A carousel card is for deciding whether to look closer.
 */
export function PropertyDiscoveryCard({ item }: { item: FeaturedProperty }) {
  return (
    <article className="discovery-card">
      <div className="discovery-card-photo">
        <Link to={item.href} aria-label={`View ${item.title}`}>
          <MarketplaceImage src={photoAt(item.imageUrl, 480)} alt={item.title} />
        </Link>
        <span className="discovery-photo-badge">{item.badge}</span>
        <ShortlistButton listingCode={item.id} title={item.title} className="discovery-save" />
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
      </div>
    </article>
  );
}
