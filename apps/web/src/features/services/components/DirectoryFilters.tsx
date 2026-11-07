import { useSearchParams } from 'react-router';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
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
 * State lives in the URL — category (or type), area, and for experts
 * minPricePaise and maxPricePaise — so results can be shared. The city is the one picked in the
 * header; providers narrow within it by area.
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
          Reset all
        </button>
        <button className="service-filter-close" aria-label="Close filters" onClick={onClose}>
          ×
        </button>
      </div>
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
          <legend>Service type</legend>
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
        <AreaFilter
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
      )}
      {/* Experts charge a consultation fee. Trades agree their price with the
          customer — the platform only connects them — so they have no rate filter. */}
      {expert ? (
        <form
          className="service-filter-panel service-price-filter"
          key={`${params.get('minPricePaise')}-${params.get('maxPricePaise')}`}
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget),
              next = new URLSearchParams(params);
            const minimum = String(form.get('min') ?? ''),
              maximum = String(form.get('max') ?? '');
            if (minimum && maximum && Number(minimum) > Number(maximum)) {
              event.currentTarget
                .querySelector<HTMLInputElement>('[name=max]')
                ?.setCustomValidity('Maximum must be at least the minimum.');
              event.currentTarget.reportValidity();
              return;
            }
            for (const [name, field] of [
              ['minPricePaise', minimum],
              ['maxPricePaise', maximum],
            ]) {
              if (field) next.set(name, String(parseRupeesToPaise(field)));
              else next.delete(name);
            }
            next.delete('offset');
            setParams(next);
          }}
        >
          <h2>Consultation fee</h2>
          <div>
            <label>
              Minimum fee (₹)
              <input
                type="number"
                min="0"
                step="0.01"
                name="min"
                onChange={(event) =>
                  event.currentTarget.form
                    ?.querySelector<HTMLInputElement>('[name=max]')
                    ?.setCustomValidity('')
                }
                placeholder="Min"
                defaultValue={
                  params.has('minPricePaise') ? Number(params.get('minPricePaise')) / 100 : ''
                }
              />
            </label>
            <span>–</span>
            <label>
              Maximum fee (₹)
              <input
                type="number"
                min="0"
                step="0.01"
                name="max"
                placeholder="Max"
                onChange={(e) => e.currentTarget.setCustomValidity('')}
                defaultValue={
                  params.has('maxPricePaise') ? Number(params.get('maxPricePaise')) / 100 : ''
                }
              />
            </label>
          </div>
          <button className="service-button service-button-primary">Apply price range</button>
        </form>
      ) : null}
    </aside>
  );
}
