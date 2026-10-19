import { Link } from 'react-router';
import { PropertyIcon } from '../../properties/components/PropertyIcon';

const categories = [
  {
    title: 'Properties',
    description: 'Buy, rent or invest in residential & commercial spaces.',
    to: '/properties',
    image: '/hd_architectural_villa.jpg',
  },
  {
    title: 'Building Materials',
    description: 'Construction essentials for every stage of your build.',
    to: '/materials',
    image: '/ultratech_cement_bags.jpg',
  },
  {
    title: 'Local Services',
    description: 'Connect with professionals for your next project.',
    to: '/services',
    image: '/trade_contractor_banner.jpg',
  },
];

export function CategoryDiscovery() {
  return (
    <section
      className="home-marketplaces"
      aria-labelledby="home-marketplaces-heading"
      id="marketplaces"
    >
      <div className="home-container home-marketplace-grid">
        <div className="home-marketplace-intro">
          <p className="home-eyebrow">Explore</p>
          <h2 id="home-marketplaces-heading">
            Explore Our
            <br />
            Marketplace
          </h2>
          <p>Everything you need to build, in one place.</p>
        </div>
        {categories.map((category) => (
          <Link key={category.to} to={category.to} className="home-category-card">
            <img src={category.image} alt="" loading="lazy" width={400} height={220} />
            <div>
              <h3>{category.title}</h3>
              <p>{category.description}</p>
              <span className="home-circle-arrow">
                <PropertyIcon name="arrow" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
