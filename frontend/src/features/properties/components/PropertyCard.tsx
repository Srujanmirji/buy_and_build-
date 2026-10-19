import { Link } from 'react-router';
import type { PropertyListing } from '../types';
import { formatArea, formatINR } from '../../../lib/formatters';
import { PropertyIcon } from './PropertyIcon';

const images = {
  Villa: '/hd_architectural_villa.jpg',
  Apartment: '/prestige_high_fields.jpg',
  Plot: '/hero_house_bg.jpg',
  Commercial: '/commercial_office_space.jpg',
};

export function PropertyCard({
  property,
  href,
  saved,
  onSave,
}: {
  property: PropertyListing;
  href: string;
  saved: boolean;
  onSave: () => void;
}) {
  return (
    <article className="property-card">
      <div className="property-card-photo">
        <Link to={href} tabIndex={-1} aria-hidden="true">
          <img src={images[property.category]} alt="" loading="lazy" />
        </Link>
        <span className="property-card-status">For {property.propertyType.toLowerCase()}</span>
        <button
          className="property-save-button"
          type="button"
          aria-label={`${saved ? 'Unsave' : 'Save'} ${property.title}`}
          aria-pressed={saved}
          onClick={onSave}
        >
          <PropertyIcon name="heart" />
        </button>
        <small>Illustrative image</small>
      </div>
      <div className="property-card-body">
        <strong className="property-price">
          {formatINR(property.pricePaise)}
          {property.propertyType === 'Rent' && <small> / month</small>}
        </strong>
        <h3>
          <Link to={href}>{property.title}</Link>
        </h3>
        <p>
          <PropertyIcon name="pin" />
          {property.locality}, {property.city}
        </p>
        <div className="property-card-specs">
          <span>
            <PropertyIcon name="area" />
            {formatArea(property.areaSqft)}
          </span>
          {property.bedrooms && (
            <span>
              <PropertyIcon name="bed" />
              {property.bedrooms} BHK
            </span>
          )}
        </div>
        <div className="property-card-verification">
          <PropertyIcon name={property.isVerified ? 'shield' : 'user'} />
          {property.isVerified ? 'Sample verified listing' : `${property.ownerType} listing`}
        </div>
      </div>
    </article>
  );
}
