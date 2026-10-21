import { Link } from 'react-router';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

const MARKETPLACES = [
  {
    title: 'Properties',
    detail: 'Buy, rent or invest in residential and commercial spaces.',
    image: '/hd_architectural_villa.jpg',
    to: '/properties',
  },
  {
    title: 'Building Materials',
    detail: 'Construction essentials from local suppliers.',
    image: '/ultratech_cement_bags.jpg',
    to: '/materials',
  },
  {
    title: 'Local Services',
    detail: 'Find professionals for your construction project.',
    image: '/electrical_plumbing_works.jpg',
    to: '/services',
  },
];

export function CategoryDiscovery() {
  return (
    <section className="marketplace-section marketplace-explore" aria-labelledby="explore-heading">
      <div className="marketplace-container marketplace-explore-layout">
        <div className="marketplace-section-heading">
          <div>
            <p className="marketplace-section-label">Explore</p>
            <h2 id="explore-heading">Explore Our Marketplace</h2>
            <p>Everything you need to build, in one place.</p>
          </div>
        </div>
        <div className="marketplace-category-grid">
          {MARKETPLACES.map((item) => (
            <Link to={item.to} key={item.title} className="marketplace-category-card">
              <div className="marketplace-category-image">
                <img src={item.image} alt="" width="600" height="360" loading="lazy" />
              </div>
              <div className="marketplace-category-content">
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.detail}</p>
                </div>
                <span className="marketplace-round-arrow">
                  <MarketplaceIcon name="arrow" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
