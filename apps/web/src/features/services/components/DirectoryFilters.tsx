import { useSearchParams } from 'react-router';
import { canonicalServiceType } from '@buybuild/contracts/service-taxonomy';
import { zExpertType } from '@buybuild/contracts/schemas';
import { expertSpecializations, groupedServiceOptions } from '../service-types';
import { AreaFilter } from './AreaFilter';
import { CheckboxFilters } from './ReferenceServices';
import '../services-reference.css';

export const splitParam = (value: string | null) => value?.split(',').filter(Boolean) ?? [];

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
}: {
  expert: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const typeKey = expert ? 'type' : 'category';
  const options = expert ? zExpertType.options.map((value) => ({ value, label: value })) : [];
  const legacySpecializations = splitParam(params.get('type')).filter((value) =>
    expertSpecializations.includes(value),
  );
  const toggle = (name: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        const values = [
          ...new Set([
            ...splitParam(current.get(name)).map((item) =>
              name === 'category' ? canonicalServiceType(item) : item,
            ),
            ...(name === 'specialization' ? legacySpecializations : []),
          ]),
        ];
        if (name === 'specialization') {
          const roles = splitParam(current.get('type')).filter(
            (value) => !legacySpecializations.includes(value),
          );
          if (roles.length) next.set('type', roles.join(','));
          else next.delete('type');
        }
        const joined = (
          values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
        ).join(',');
        if (joined) next.set(name, joined);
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
        <button type="button" onClick={() => setParams({})}>
          Clear filters
        </button>
        <button className="service-filter-close" aria-label="Close filters" onClick={onClose}>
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
      {expert ? (
        <>
          <CheckboxFilters
            heading="Expert type"
            options={options}
            selected={splitParam(params.get(typeKey))}
            onChange={(value) => toggle(typeKey, value)}
            moreLabel="expert types"
          />
          <CheckboxFilters
            heading="Specialization"
            options={expertSpecializations.map((value) => ({ value, label: value }))}
            selected={[...splitParam(params.get('specialization')), ...legacySpecializations]}
            onChange={(value) => toggle('specialization', value)}
            moreLabel="specializations"
          />
        </>
      ) : (
        <fieldset className="service-filter-panel">
          <legend>Service category</legend>
          {groupedServiceOptions.map(({ heading, options: services }) => (
            <details
              className="service-niche"
              key={heading}
              open={
                services.some(({ value }) => splitParam(params.get('category')).includes(value)) ||
                undefined
              }
            >
              <summary>{heading}</summary>
              <div className="service-subtype-options">
                {services.map(({ label, value }) => (
                  <label className="service-filter-option" key={value}>
                    <input
                      type="checkbox"
                      checked={splitParam(params.get('category'))
                        .map(canonicalServiceType)
                        .includes(value)}
                      onChange={() => toggle('category', value)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </details>
          ))}
        </fieldset>
      )}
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
