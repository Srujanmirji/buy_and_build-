import { useEffect, useState } from 'react';
import { data, Link, Navigate, useParams } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import { zProviderCategoryCount } from '@buybuild/contracts/schemas';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';
import {
  directorySections,
  findGroup,
  groupHref,
  hasOwnPage,
  resultsHref,
  specificOptions,
  type DirectoryGroup,
  type GroupOption,
} from '../catalogue-navigation';
import '../../../styles/services-reference.css';
import '../components/services-touch.css';
import { apiFetch } from '../../../shared/api/api-origin';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export const meta: MetaFunction = ({ params, matches }) => {
  const group = findGroup(params.section, params.group);
  if (!group) {
    return [{ title: 'Services — Buy N Build' }, { name: 'robots', content: 'noindex' }];
  }
  return publicPageTags({
    title: `${group.heading} — Buy N Build`,
    description: `${group.heading} on Buy N Build. Pick exactly what you need and see who is listed near you.`,
    url: pageUrl(matches, `/services/${group.sectionSlug}/${group.slug}`),
    // With one option or none the page only opens the results.
    isIndexed: hasOwnPage(group),
  });
};

/** Only the status: an unknown list is a real 404, and the page below still says so in its own words. */
export function loader({ params }: LoaderFunctionArgs) {
  return findGroup(params.section, params.group) ? null : data(null, { status: 404 });
}

/** Providers per category in the city, fetched once for the whole page. */
function useCategoryCounts(city: string, enabled: boolean) {
  const [counts, setCounts] = useState<Map<string, number> | null>(null);
  useEffect(() => {
    if (!enabled || city.length < 2) return;
    let current = true;
    apiFetch(`/v1/providers/category-counts?city=${encodeURIComponent(city)}`, {
      credentials: 'include',
    })
      .then((response) => (response.ok ? response.json() : Promise.reject(response)))
      .then((json: unknown) => {
        const rows = zProviderCategoryCount.array().parse(json);
        if (current) setCounts(new Map(rows.map((row) => [row.category, row.total])));
      })
      // Counts only add detail; without them the page still works.
      .catch(() => current && setCounts(null));
    return () => {
      current = false;
    };
  }, [city, enabled]);
  return counts;
}

const countFor = (option: GroupOption, counts: Map<string, number> | null) =>
  counts ? option.terms.reduce((sum, term) => sum + (counts.get(term) ?? 0), 0) : 0;

function OptionTile({
  group,
  option,
  count,
}: {
  group: DirectoryGroup;
  option: GroupOption;
  count: number;
}) {
  return (
    <li>
      <Link
        to={resultsHref(group, option)}
        className={`svc-group-option${option.all ? ' svc-group-option-all' : ''}`}
      >
        <span className="svc-home-icon" aria-hidden="true">
          <MarketplaceIcon name={option.all ? 'star' : group.icon} />
        </span>
        <span className="svc-group-option-name">{option.label}</span>
        {count > 0 ? (
          <span className="svc-group-option-count">
            {count} {count === 1 ? 'provider' : 'providers'}
          </span>
        ) : null}
      </Link>
    </li>
  );
}

/** One group of the catalogue, e.g. Construction Workers: pick the exact service. */
export function ServiceGroupPage() {
  const { section, group: groupSlug } = useParams();
  const group = findGroup(section, groupSlug);
  const city = placeLabel(useSelectedPlace());
  const counts = useCategoryCounts(city, Boolean(group && !group.expert));

  if (!group)
    return (
      <div className="services-reference svc-page">
        <div className="svc-group">
          <h1>This service list was not found</h1>
          <p className="svc-group-lead">
            <Link to="/services">See all services →</Link>
          </p>
        </div>
      </div>
    );

  // Nothing to choose between: open the results directly.
  if (!hasOwnPage(group)) return <Navigate to={groupHref(group)} replace />;

  const allOption = group.options.find((option) => option.all);
  const others = specificOptions(group);
  const siblings = findSiblings(group);

  return (
    <div className="services-reference svc-page">
      <div className="svc-group">
        <nav className="svc-trail" aria-label="Breadcrumb">
          <Link to="/services">Services</Link>
          <span aria-hidden="true">›</span>
          <Link to={`/services#sec-${group.sectionSlug}`}>{group.section}</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">{group.heading}</span>
        </nav>
        <h1>
          {group.heading} in {city}
        </h1>
        <p className="svc-group-lead">
          Choose the kind of {group.expert ? 'expert' : 'service'} you need.
        </p>
        <ul className="svc-group-options">
          {allOption ? (
            <OptionTile group={group} option={allOption} count={countFor(allOption, counts)} />
          ) : null}
          {others.map((option) => (
            <OptionTile
              key={option.id}
              group={group}
              option={option}
              count={countFor(option, counts)}
            />
          ))}
        </ul>
        {siblings.length ? (
          <p className="svc-group-more">
            Other groups in {group.section}:{' '}
            {siblings.map((sibling, index) => (
              <span key={sibling.slug}>
                {index ? ' · ' : ''}
                <Link to={groupHref(sibling)}>{sibling.heading}</Link>
              </span>
            ))}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function findSiblings(group: DirectoryGroup) {
  const groups =
    directorySections.find((section) => section.slug === group.sectionSlug)?.groups ?? [];
  return groups.filter((other) => other !== group);
}

// Route module: the framework renders the default export for this path.
export default ServiceGroupPage;
