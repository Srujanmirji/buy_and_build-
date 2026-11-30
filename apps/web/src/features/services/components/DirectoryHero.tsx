import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  MarketplaceIcon,
  type MarketplaceIconName,
} from '../../../shared/components/MarketplaceIcon';
import { placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';
import { splitParam } from './DirectoryFilters';
import { ReferenceServicesNav } from './ReferenceServices';

/**
 * Shortcuts into the service type filter. Each value is one the filter
 * already offers, so a chip and its checkbox are the same choice.
 */
const providerCategories: { label: string; value: string; icon: MarketplaceIconName }[] = [
  { label: 'Construction', value: 'contractors', icon: 'crane' },
  { label: 'Plumbing', value: 'plumbers', icon: 'droplet' },
  { label: 'Electrical', value: 'electricians', icon: 'zap' },
  { label: 'Architecture', value: 'architects', icon: 'ruler' },
  { label: 'Interior Design', value: 'interiors', icon: 'home' },
  { label: 'Painting', value: 'painting', icon: 'brush' },
];

const expertCategories: { label: string; value: string; icon: MarketplaceIconName }[] = [
  { label: 'Residential', value: 'Residential', icon: 'home' },
  { label: 'Commercial', value: 'Commercial', icon: 'building' },
  { label: 'Turnkey projects', value: 'Turnkey Construction Projects', icon: 'crane' },
  { label: 'Interior design', value: 'Residential Interior Design', icon: 'ruler' },
  { label: 'Vastu', value: 'Vastu', icon: 'sun' },
  { label: 'Sustainable', value: 'Sustainable', icon: 'zap' },
];

export function DirectoryHero({
  expert,
  onViewAll,
  showCategories = true,
}: {
  expert: boolean;
  /** Opens the full filter list, for every category the chips do not show. */
  onViewAll: () => void;
  /** The Services home lists every category as tiles, so it hides the chips. */
  showCategories?: boolean;
}) {
  const city = placeLabel(useSelectedPlace());
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const typeKey = expert ? 'type' : 'category';
  const chosen = splitParam(params.get(typeKey));
  const categories = expert ? expertCategories : providerCategories;

  const setParam = (name: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        next.delete('offset');
        return next;
      },
      { replace: true },
    );
  const toggle = (value: string) =>
    setParam(
      typeKey,
      (chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value]).join(','),
    );

  const goToResults = () =>
    document.getElementById('service-results')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="svc-band-inner">
      <ReferenceServicesNav />
      <div className="svc-promo-hero">
        <section className={`svc-hero-panel${expert ? ' svc-hero-panel-expert' : ''}`}>
          <img
            src={expert ? '/trade_contractor_banner.jpg' : '/repairs_technician_banner.jpg'}
            alt=""
          />
          <div className="svc-hero-panel-copy">
            <p className="svc-hero-eyebrow">
              {expert
                ? 'Advice for every stage of your project'
                : 'Local professionals for your next project'}
            </p>
            <h1>
              {expert ? 'Find trusted expert advisors' : 'Find trusted service professionals'}
            </h1>
            <p>
              {expert
                ? 'Engineers, architects and project advisors for every stage of your project.'
                : 'Skilled experts for your home construction, renovation and maintenance needs.'}
            </p>
            <form
              className="svc-panel-search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                setParam('q', query.trim());
                goToResults();
              }}
            >
              <MarketplaceIcon name="search" className="svc-hero-search-icon" />
              <label className="sr-only" htmlFor="services-search">
                {expert ? 'Search experts' : 'Search providers'}
              </label>
              <input
                id="services-search"
                type="search"
                maxLength={expert ? 160 : 120}
                placeholder={expert ? 'e.g. architect, vastu…' : 'e.g. plumber, painter…'}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  if (event.target.value === '') setParam('q', '');
                }}
              />
              <span className="svc-panel-city" title="Change the city at the top of the page">
                <MarketplaceIcon name="pin" className="svc-hero-search-icon" />
                {city}
              </span>
              <button type="submit">Search</button>
            </form>
            <Link
              className="svc-hero-list-link"
              to={
                expert
                  ? '/services/list-your-business?category=expert_advisory'
                  : '/services/list-your-business'
              }
            >
              {expert
                ? 'Are you an expert? Join as an expert'
                : 'Own a business? List your business'}{' '}
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </section>
      </div>

      {showCategories ? (
        <div className="svc-hero-categories">
          <h2>{expert ? 'Popular expert categories' : 'Popular service categories'}</h2>
          <div className="svc-hero-chips">
            {categories.map((category) => (
              <button
                key={category.value}
                type="button"
                aria-pressed={chosen.includes(category.value)}
                onClick={() => toggle(category.value)}
              >
                <MarketplaceIcon name={category.icon} className="svc-hero-chip-icon" />
                {category.label}
              </button>
            ))}
            <button type="button" className="svc-hero-view-all" onClick={onViewAll}>
              View all <MarketplaceIcon name="arrow" className="svc-btn-arrow" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
