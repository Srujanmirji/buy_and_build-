import { Link } from 'react-router';
import { BUYER_CATEGORIES, navigationContent } from '../property-navigation';
import { PropertyIcon } from './PropertyIcon';
import { propertyUrl } from '../property-search';

export function PropertyMegaMenu({
  section,
  category,
  city,
  onCategory,
  onClose,
}: {
  section: string;
  category: string;
  city: string;
  onCategory: (value: string) => void;
  onClose: () => void;
}) {
  const content = navigationContent(section, category, city);
  return (
    <div className="property-mega" id="property-mega-panel" aria-label={`${section} navigation`}>
      <div className="property-mega-sidebar">
        {section === 'For Buyers' ? (
          BUYER_CATEGORIES.map((item, index) => (
            <button
              key={item}
              type="button"
              aria-pressed={category === item}
              onMouseEnter={() => onCategory(item)}
              onClick={() => onCategory(item)}
            >
              <PropertyIcon
                name={(['home', 'pin', 'building', 'pin', 'chart', 'book'] as const)[index]}
              />
              {item}
              <PropertyIcon name="chevron" />
            </button>
          ))
        ) : (
          <>
            <PropertyIcon name={section === 'Insights' ? 'book' : 'home'} />
            <h2>{section}</h2>
            <p>Find your next step with Buy N Build.</p>
          </>
        )}
        <Link className="property-mega-help" to="/support" onClick={onClose}>
          <PropertyIcon name="phone" />
          <span>
            Need a hand?<strong>Visit our help centre</strong>
          </span>
        </Link>
      </div>
      <div className="property-mega-column">
        <h3>{content.title}</h3>
        {content.links.map((item) => (
          <Link key={item.label} to={item.href} onClick={onClose}>
            {item.label}
            <PropertyIcon name="chevron" />
          </Link>
        ))}
        {section === 'For Tenants' && (
          <p className="property-unavailable">PG / co-living listings are not available yet.</p>
        )}
      </div>
      <div className="property-mega-column">
        <h3>{section === 'Insights' ? 'Coming to insights' : 'Popular searches'}</h3>
        {content.popular.map((item) => (
          <Link key={item.label} to={item.href} onClick={onClose}>
            {item.label}
            <PropertyIcon name="chevron" />
          </Link>
        ))}
        {section === 'Insights' && (
          <p className="property-unavailable">
            Price trends, resident reviews, EMI and affordability calculators will appear when
            connected.
          </p>
        )}
      </div>
      <aside className="property-mega-insights">
        <div className="property-insights-title">
          <PropertyIcon name="chart" />
          <h2>Insights</h2>
          <PropertyIcon name="arrow" />
        </div>
        {[
          {
            title: 'Understand localities',
            text: 'Explore places in your selected city.',
            href: propertyUrl(city) + '#localities',
            icon: 'pin',
          },
          {
            title: 'Property guides',
            text: 'Find help with your property search.',
            href: '/support',
            icon: 'book',
          },
          {
            title: 'Your next move',
            text: 'Browse homes that fit your budget.',
            href: propertyUrl(city) + '#budget',
            icon: 'home',
          },
        ].map((item) => (
          <Link key={item.title} to={item.href} onClick={onClose}>
            <span className="property-round-icon">
              <PropertyIcon name={item.icon as 'pin' | 'book' | 'home'} />
            </span>
            <span>
              <strong>{item.title}</strong>
              <small>{item.text}</small>
            </span>
          </Link>
        ))}
        <p>Resident reviews and price trends: not yet available.</p>
        <p>EMI and affordability calculators: not yet available.</p>
      </aside>
    </div>
  );
}
