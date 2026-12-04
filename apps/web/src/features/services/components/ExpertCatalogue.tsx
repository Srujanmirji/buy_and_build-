import { useState } from 'react';
import { Link } from 'react-router';
import { directorySections, resultsHref, specificOptions } from '../catalogue-navigation';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { serviceIcon } from '../service-icons';

/** Expert types are a single Sheet1 group, not invented service subcategories. */
export function ExpertCatalogue() {
  const [expanded, setExpanded] = useState(false);
  const group = directorySections.flatMap((section) => section.groups).find((item) => item.expert);
  if (!group) return null;
  const options = specificOptions(group);
  const all = group.options.find((option) => option.all);
  const remaining = options.slice(3);
  return (
    <section className="svc-home-section svc-browse-section" aria-labelledby="expert-types-heading">
      <div className="svc-browse-heading">
        <h2 id="expert-types-heading">Expert Consultants</h2>
        {all ? (
          <Link className="svc-browse-all" to={resultsHref(group, all)}>
            Browse all expert advisors
          </Link>
        ) : null}
      </div>
      <ul className="svc-browse-categories" aria-label="Featured expert types">
        {options.slice(0, 3).map((option) => (
          <li key={option.id}>
            <Link to={resultsHref(group, option)} className="svc-browse-category">
              <span className="svc-browse-icon" aria-hidden="true">
                <MarketplaceIcon name={serviceIcon(option.label, 'ruler')} />
              </span>
              <span className="svc-browse-name">{option.label}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="svc-browse-details">
        <div className="svc-browse-heading">
          <h3>More expert types</h3>
        </div>
        <ul className="svc-browse-services" aria-label="More expert types" id="more-expert-types">
          {(expanded ? remaining : remaining.slice(0, 6)).map((option) => (
            <li key={option.id}>
              <Link to={resultsHref(group, option)} className="svc-browse-service">
                <span className="svc-browse-icon" aria-hidden="true">
                  <MarketplaceIcon name={serviceIcon(option.label, 'ruler')} />
                </span>
                <span className="svc-browse-service-name">{option.label}</span>
              </Link>
            </li>
          ))}
        </ul>
        {remaining.length > 6 ? (
          <button
            type="button"
            className="svc-browse-more svc-browse-services-more"
            aria-expanded={expanded}
            aria-controls="more-expert-types"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'Show fewer expert types' : `View all ${options.length} expert types`}
            <span aria-hidden="true">{expanded ? ' −' : ' +'}</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}
