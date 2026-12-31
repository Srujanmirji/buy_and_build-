import { useSearchParams } from 'react-router';
import { expertFilters, providerFilters } from '@buybuild/contracts/trade-catalogue';
import { allOf, displayLabel } from '@buybuild/contracts/trade-labels';
import { filterValues } from '../directory-catalogue';
import { AreaFilter } from './AreaFilter';
import { ICON_TIP } from '../../../shared/lib/icon-tip';
import '../../../styles/services-reference.css';
import './services-touch.css';

export const splitParam = filterValues;

/**
 * The directory's filter column: service or expert type, location and rate.
 *
 * State lives in the URL — category (or type), area and rating — so results
 * can be shared. The city is the one picked in the header; providers narrow
 * within it by area. There is no price filter: the platform connects people,
 * and the price is theirs to agree.
 */
export function DirectoryFilters({
  expert,
  open,
  onClose,
  showClear,
}: {
  expert: boolean;
  open: boolean;
  onClose: () => void;
  showClear: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const sections = expert ? expertFilters : providerFilters;
  const selected = splitParam(params.get('serviceFilter'));
  const toggle = (name: string, value: string, conflicts: readonly string[] = []) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        const values = splitParam(current.get(name));
        const updated = values.includes(value)
          ? values.filter((item) => item !== value)
          : [...values.filter((item) => !conflicts.includes(item)), value];
        if (updated.length) next.set(name, updated.join(','));
        else next.delete(name);
        next.delete('offset');
        return next;
      },
      { replace: true },
    );
  return (
    <aside
      className={`service-directory-filters${open ? ' service-filters-open' : ''}`}
      aria-label="Professional filters"
    >
      <div className="service-filter-reset">
        <strong>Filters</strong>
        {showClear ? (
          <button type="button" onClick={() => setParams({})}>
            Clear filters
          </button>
        ) : null}
        <button
          className={`service-filter-close relative ${ICON_TIP}`}
          aria-label="Close filters"
          data-tip="Close filters"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <AreaFilter
        withAreas={!expert}
        selected={splitParam(params.get('area'))}
        onToggle={(area) => toggle('area', area)}
        onCityChange={() =>
          setParams(
            (current) => {
              const next = new URLSearchParams(current);
              next.delete('area');
              next.delete('offset');
              return next;
            },
            { replace: true },
          )
        }
      />
      <fieldset className="service-filter-panel">
        <legend>{expert ? 'Expert type' : 'Service category'}</legend>
        {sections.map(({ heading, niches }) => {
          const items = niches.map((niche) => {
            const choices = niche.options.map((option) => (
              <label className="service-filter-option" key={option.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(option.id)}
                  onChange={() =>
                    toggle(
                      'serviceFilter',
                      option.id,
                      niche.options.filter((item) => option.all || item.all).map((item) => item.id),
                    )
                  }
                />
                {option.all ? allOf(displayLabel(niche.heading)) : displayLabel(option.label)}
              </label>
            ));
            if (!niche.choices || niche.heading === heading) {
              return <div key={niche.id}>{choices}</div>;
            }
            return (
              <details
                className="service-niche"
                key={niche.id}
                open={niche.options.some(({ id }) => selected.includes(id)) || undefined}
              >
                <summary>{displayLabel(niche.heading)}</summary>
                <div className="service-subtype-options">{choices}</div>
              </details>
            );
          });
          if (!heading) return <div key={niches[0]?.id}>{items}</div>;
          return (
            <details
              className="service-niche"
              key={heading}
              open={
                niches.some(({ options }) => options.some(({ id }) => selected.includes(id))) ||
                undefined
              }
            >
              <summary>{displayLabel(heading)}</summary>
              <div className="service-subtype-options">{items}</div>
            </details>
          );
        })}
      </fieldset>
      {expert ? null : (
        <fieldset className="service-filter-panel svc-rating-filter">
          <legend>Rating</legend>
          {[4, 3, 2].map((stars) => (
            <label className="service-filter-option" key={stars}>
              <input
                type="radio"
                name="rating"
                checked={params.get('rating') === String(stars)}
                onChange={() =>
                  setParams(
                    (current) => {
                      const next = new URLSearchParams(current);
                      next.set('rating', String(stars));
                      next.delete('offset');
                      return next;
                    },
                    { replace: true },
                  )
                }
              />
              <span className="svc-stars" aria-hidden="true">
                {'★'.repeat(stars)}
                <span>{'★'.repeat(5 - stars)}</span>
              </span>
              {stars} &amp; above
            </label>
          ))}
          {params.has('rating') ? (
            <button
              type="button"
              className="service-show-more"
              onClick={() =>
                setParams(
                  (current) => {
                    const next = new URLSearchParams(current);
                    next.delete('rating');
                    next.delete('offset');
                    return next;
                  },
                  { replace: true },
                )
              }
            >
              Any rating
            </button>
          ) : null}
        </fieldset>
      )}
    </aside>
  );
}
