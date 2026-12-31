import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';
import './services-touch.css';

export function DirectoryHero({ expert }: { expert: boolean }) {
  const city = placeLabel(useSelectedPlace());
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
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
  const goToResults = () =>
    document.getElementById('service-results')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="svc-band-inner">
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
                className="min-h-11"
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
              <button type="submit" className="min-h-11">
                Search
              </button>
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
    </div>
  );
}
