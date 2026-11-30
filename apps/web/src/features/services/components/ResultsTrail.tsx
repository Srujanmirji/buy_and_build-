import { Link, useSearchParams } from 'react-router';
import { findOption, resultsHref, specificOptions } from '../catalogue-navigation';

/**
 * Above the results, when they came from a tile: where you are
 * (Services › Section › Group › Service) and the other services in the
 * same group, one tap away.
 */
export function ResultsTrail() {
  const [params] = useSearchParams();
  const ids = (params.get('serviceFilter') ?? '').split(',').filter(Boolean);
  const found = ids.length === 1 ? findOption(ids[0]!) : null;
  if (!found) return null;
  const { group, option } = found;
  const groupPage = `/services/${group.sectionSlug}/${group.slug}`;
  const siblings = specificOptions(group);

  return (
    <div className="svc-results-trail">
      <nav className="svc-trail" aria-label="Breadcrumb">
        <Link to="/services">Services</Link>
        <span aria-hidden="true">›</span>
        <Link to={`/services#sec-${group.sectionSlug}`}>{group.section}</Link>
        <span aria-hidden="true">›</span>
        {siblings.length > 1 ? (
          <Link to={groupPage}>{group.heading}</Link>
        ) : (
          <span>{group.heading}</span>
        )}
        {option.all || siblings.length <= 1 ? null : (
          <>
            <span aria-hidden="true">›</span>
            <span aria-current="page">{option.label}</span>
          </>
        )}
      </nav>
      {siblings.length > 1 ? (
        <div className="svc-trail-chips" role="list" aria-label={`Other ${group.heading}`}>
          {group.options.map((choice) => (
            <Link
              key={choice.id}
              role="listitem"
              to={resultsHref(group, choice)}
              aria-current={choice.id === option.id ? 'page' : undefined}
            >
              {choice.all ? 'All' : choice.label}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
