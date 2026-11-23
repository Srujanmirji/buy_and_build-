import { Link } from 'react-router';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { directorySections, groupHref } from '../catalogue-navigation';
import { DirectoryHero } from './DirectoryHero';

/**
 * The Services front page: the banner and search, then every section of the
 * catalogue as tiles. Results appear only after someone picks what they need.
 */
export function ServicesHome() {
  return (
    <div className="services-reference svc-page">
      <div className="svc-hero-band">
        <DirectoryHero
          expert={false}
          showCategories={false}
          onViewAll={() =>
            document
              .getElementById('service-sections')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }
        />
      </div>
      <div className="svc-home" id="service-sections">
        {directorySections.map((section) => (
          <section
            key={section.slug}
            className="svc-home-section"
            aria-labelledby={`sec-${section.slug}`}
          >
            <h2 id={`sec-${section.slug}`}>{section.heading}</h2>
            <ul className="svc-home-tiles">
              {section.groups.map((group) => (
                <li key={`${group.expert ? 'x' : 'p'}-${group.slug}`}>
                  <Link to={groupHref(group)} className="svc-home-tile">
                    <span className="svc-home-icon" aria-hidden="true">
                      <MarketplaceIcon name={group.icon} />
                    </span>
                    <span>{group.heading}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
