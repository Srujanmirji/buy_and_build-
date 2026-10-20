import { Link } from 'react-router';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

/**
 * The trades a visitor can browse, as doors into the directory.
 *
 * This replaced four provider cards that showed the seeded sample businesses
 * with ratings like "5.0 / 5 (62 reviews)". Nobody can leave a review yet, so
 * every one of those numbers was written by us — and invented reviews shown
 * to customers are the one kind of filler that is not just embarrassing.
 *
 * Categories need no demo data: they are real filters on the real directory.
 * The labels are the ones the services page already uses, so the link lands
 * on that chip already selected.
 */
const CATEGORIES = [
  {
    label: 'Architects',
    detail: 'Plans, approvals and design for your build.',
    image: '/buildright_architects.jpg',
  },
  {
    label: 'Contractors',
    detail: 'Civil and structural work, from foundation to finish.',
    image: '/trade_contractor_banner.jpg',
  },
  {
    label: 'Electricians',
    detail: 'Wiring, fittings and safety checks.',
    image: '/electrical_plumbing_works.jpg',
  },
  {
    label: 'Plumbers',
    detail: 'Supply lines, drainage and sanitary fittings.',
    image: '/repairs_technician_banner.jpg',
  },
] as const;

export function ServiceCategories() {
  return (
    <section className="marketplace-section" aria-labelledby="services-heading">
      <div className="marketplace-container">
        <div className="marketplace-section-heading">
          <div>
            <p className="marketplace-section-label">Trusted services</p>
            <h2 id="services-heading">Trusted Local Services</h2>
            <p>Find experienced professionals for your construction needs.</p>
          </div>
          <Link to="/services" className="marketplace-text-link">
            View all services
            <MarketplaceIcon name="arrow" />
          </Link>
        </div>
        <ul className="discovery-grid discovery-grid-services">
          {CATEGORIES.map((category) => (
            <li key={category.label}>
              <Link
                to={`/services?${new URLSearchParams({ category: category.label })}`}
                className="marketplace-category-card"
              >
                <div className="marketplace-category-image">
                  <img src={category.image} alt="" width="600" height="360" loading="lazy" />
                </div>
                <div className="marketplace-category-content">
                  <div>
                    <h3>{category.label}</h3>
                    <p>{category.detail}</p>
                  </div>
                  <span className="marketplace-round-arrow">
                    <MarketplaceIcon name="arrow" />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
