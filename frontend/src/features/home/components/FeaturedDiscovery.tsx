import { Link } from 'react-router';
import { PROPERTY_LISTINGS } from '../../properties/fixtures';
import { MATERIALS_CATALOG } from '../../materials/fixtures';
import { SERVICE_PROVIDERS } from '../../services/fixtures';
import { PropertyIcon } from '../../properties/components/PropertyIcon';
import { formatArea, formatINR } from '../../../lib/formatters';

const propertyImages = {
  Villa: '/hd_architectural_villa.jpg',
  Apartment: '/prestige_high_fields.jpg',
  Commercial: '/commercial_office_space.jpg',
  Plot: '/hero_house_bg.jpg',
};
const serviceImages = {
  Architects: '/buildright_architects.jpg',
  Plumbers: '/electrical_plumbing_works.jpg',
  Electricians: '/ramesh_electrician.jpg',
  Contractors: '/trade_contractor_banner.jpg',
};
const featuredMaterials = MATERIALS_CATALOG.filter((sku) =>
  ['mat-101', 'mat-102', 'mat-103', 'mat-108'].includes(sku.id),
);

export function FeaturedDiscovery() {
  return (
    <div className="home-container home-featured-sections">
      <p className="home-catalogue-note">
        Explore the sample catalogue. Photos are illustrative; availability and prices are for
        demonstration.
      </p>
      <section aria-labelledby="home-properties-heading">
        <div className="home-section-header">
          <div>
            <p className="home-eyebrow">Featured</p>
            <h2 id="home-properties-heading">Featured Properties</h2>
            <p>Discover homes, workspaces and land for your next chapter.</p>
          </div>
          <Link className="home-text-link" to="/properties">
            View all properties <PropertyIcon name="arrow" />
          </Link>
        </div>
        <div className="home-card-grid">
          {PROPERTY_LISTINGS.map((property) => (
            <Link
              key={property.id}
              to={`/properties?listing=${property.id}&city=Hubballi%E2%80%93Dharwad&intent=${property.propertyType === 'Rent' ? 'rent' : 'buy'}`}
              className="home-property-card"
            >
              <div className="home-property-photo">
                <img
                  src={propertyImages[property.category]}
                  alt=""
                  width={400}
                  height={220}
                  loading="lazy"
                />
                <span>For {property.propertyType === 'Rent' ? 'rent' : 'sale'}</span>
              </div>
              <div className="home-property-body">
                <h3>{property.title}</h3>
                <p>
                  <PropertyIcon name="pin" />
                  {property.locality}, {property.city}
                </p>
                <strong>
                  {formatINR(property.pricePaise)}
                  {property.propertyType === 'Rent' && <small> / month</small>}
                </strong>
                <div className="home-property-specs">
                  <span>
                    <PropertyIcon name={property.bedrooms ? 'bed' : 'building'} />
                    {property.bedrooms ? `${property.bedrooms} BHK` : property.category}
                  </span>
                  <span>
                    <PropertyIcon name="area" />
                    {formatArea(property.areaSqft)}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>
      <section aria-labelledby="home-materials-heading">
        <div className="home-section-header">
          <div>
            <p className="home-eyebrow">Top materials</p>
            <h2 id="home-materials-heading">Featured Building Materials</h2>
            <p>The essentials for a strong foundation.</p>
          </div>
          <Link className="home-text-link" to="/materials">
            View all materials <PropertyIcon name="arrow" />
          </Link>
        </div>
        <div className="home-card-grid">
          {featuredMaterials.map((sku) => (
            <article key={sku.id} className="home-material-card">
              <img src={sku.imageUrl} alt="" loading="lazy" width={140} height={180} />
              <div>
                <h3>
                  <Link to={`/materials?search=${encodeURIComponent(sku.name)}`}>{sku.name}</Link>
                </h3>
                <p>
                  Per {sku.unit} · Min. {sku.minOrderQty} {sku.unit}
                  {sku.minOrderQty > 1 ? 's' : ''}
                </p>
                <strong>
                  {formatINR(sku.pricePaise)} <del>{formatINR(sku.mrpPaise)}</del>
                </strong>
                <Link
                  className="home-material-action"
                  to={`/materials?search=${encodeURIComponent(sku.name)}`}
                >
                  View material <PropertyIcon name="arrow" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section aria-labelledby="home-services-heading">
        <div className="home-section-header">
          <div>
            <p className="home-eyebrow">Local expertise</p>
            <h2 id="home-services-heading">Trusted Local Services</h2>
            <p>Find professionals for your construction needs.</p>
          </div>
          <Link className="home-text-link" to="/services">
            View all services <PropertyIcon name="arrow" />
          </Link>
        </div>
        <div className="home-card-grid">
          {SERVICE_PROVIDERS.map((provider) => (
            <Link
              key={provider.id}
              className="home-service-card"
              to={`/services?category=${encodeURIComponent(provider.category)}&city=Hubballi`}
            >
              <img
                src={serviceImages[provider.category]}
                alt=""
                width={400}
                height={180}
                loading="lazy"
              />
              <div>
                <h3>
                  {provider.category === 'Architects'
                    ? 'Architects & Designers'
                    : provider.category === 'Contractors'
                      ? 'Civil Contractors'
                      : provider.category}
                </h3>
                <p>
                  <span aria-hidden="true" className="home-star">
                    ★
                  </span>{' '}
                  {(provider.ratingSum / provider.ratingCount).toFixed(1)}{' '}
                  <span>({provider.ratingCount} sample reviews)</span>
                </p>
                <span className="home-circle-arrow">
                  <PropertyIcon name="arrow" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
