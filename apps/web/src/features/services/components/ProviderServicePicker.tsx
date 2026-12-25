import { useRef, useState, type ReactNode } from 'react';
import {
  MarketplaceIcon,
  type MarketplaceIconName,
} from '../../../shared/components/MarketplaceIcon';
import { displayLabel, tradeNiches } from '@buybuild/contracts/trade-labels';
import { directorySections } from '../catalogue-navigation';
import { serviceIcon } from '../service-icons';
import './services-browse.css';

export const expertConsultantsNiche = 'expert-consultants';

const sectionIcons: MarketplaceIconName[] = ['home', 'brush', 'zap', 'calendar', 'key', 'grid'];

/** The browsing hierarchy as local form controls; selections never navigate away. */
export function ProviderServicePicker({
  nicheId,
  category,
  available,
  loading,
  error,
  expertOptions,
  locked = false,
  onNicheChange,
  onServiceChange,
}: {
  nicheId: string;
  category: string;
  available: ReadonlySet<string>;
  loading: boolean;
  error?: string;
  expertOptions?: ReactNode;
  locked?: boolean;
  onNicheChange: (id: string) => void;
  onServiceChange: (term: string) => void;
}) {
  const niche = tradeNiches.find((item) => item.id === nicheId);
  const [browsedSection, setBrowsedSection] = useState('');
  const [expanded, setExpanded] = useState(false);
  const categoryTrigger = useRef<HTMLButtonElement | null>(null);
  const tradesOpen = !!niche && (!category || expanded);
  const expertSelected = nicheId === expertConsultantsNiche;
  const sectionLabel = expertSelected ? 'Build and Repair' : (niche?.section ?? browsedSection);
  const section =
    directorySections.find(
      (item) =>
        item.heading === displayLabel(sectionLabel.toUpperCase()) ||
        (item.heading === 'More' && sectionLabel === 'More Services'),
    ) ?? directorySections[0];
  const groups = tradeNiches.filter(
    (item) =>
      displayLabel(item.section.toUpperCase()) === section.heading ||
      (section.heading === 'More' && item.section === 'More Services'),
  );
  const directCategories = tradeNiches.filter((item) => item.section === 'More Services');
  const moreSection = directorySections.find((item) => item.heading === 'More');
  const expertGroup = section.groups.find((group) => group.expert);
  if (expertGroup && expertOptions) {
    groups.push({
      id: expertConsultantsNiche,
      heading: expertGroup.heading,
      section: section.heading,
      choices: [],
    });
  }
  const label = (value: string) => displayLabel(value.toUpperCase());
  const selectNiche = (id: string, trigger: HTMLButtonElement) => {
    categoryTrigger.current = trigger;
    setExpanded(nicheId === id && category ? !expanded : true);
    if (nicheId !== id) onNicheChange(id);
  };
  const showingDirectCategory = section.heading === 'More';
  return (
    <fieldset
      className="registration-service-picker"
      aria-describedby={error ? 'registration-service-error' : undefined}
    >
      <legend>Service category *</legend>
      <p className="registration-picker-help">
        Choose your section, category and main service below.
      </p>
      <div role="group" aria-label="Main service sections" className="registration-section-grid">
        {directorySections
          .filter((item) => item.heading !== 'More')
          .map((item, index) => (
            <button
              type="button"
              key={item.slug}
              className="svc-browse-category"
              disabled={locked}
              aria-pressed={section.slug === item.slug}
              aria-controls="registration-categories"
              onClick={() => {
                if (item.slug === section.slug) return;
                setExpanded(false);
                setBrowsedSection(item.heading);
                onNicheChange('');
              }}
            >
              <span className="svc-browse-icon" aria-hidden="true">
                <MarketplaceIcon name={sectionIcons[index] ?? 'grid'} />
              </span>
              <span className="svc-browse-name">{item.heading}</span>
            </button>
          ))}
        {directCategories.map((item) => (
          <button
            key={item.id}
            type="button"
            className="svc-browse-category"
            disabled={locked}
            aria-pressed={nicheId === item.id}
            aria-expanded={nicheId === item.id && tradesOpen}
            aria-controls="registration-services"
            onClick={(event) => selectNiche(item.id, event.currentTarget)}
          >
            <span className="svc-browse-icon" aria-hidden="true">
              <MarketplaceIcon
                name={
                  moreSection?.groups.find((group) => group.heading === label(item.heading))
                    ?.icon ?? 'grid'
                }
              />
            </span>
            <span className="svc-browse-name">{label(item.heading)}</span>
          </button>
        ))}
      </div>
      {!showingDirectCategory ? (
        <>
          <p className="registration-category-heading">
            {section.heading}
            <span>Choose a category</span>
          </p>
          <div
            className="registration-categories"
            id="registration-categories"
            role="group"
            aria-label="Service categories"
          >
            {groups.map((item) => {
              const icon =
                section.groups.find((group) => label(item.heading) === group.heading)?.icon ??
                'grid';
              return (
                <button
                  type="button"
                  key={item.id}
                  className="svc-browse-category"
                  disabled={locked}
                  aria-pressed={nicheId === item.id}
                  aria-expanded={nicheId === item.id && (expertSelected || tradesOpen)}
                  aria-controls="registration-services"
                  onClick={(event) => selectNiche(item.id, event.currentTarget)}
                >
                  <span className="svc-browse-icon" aria-hidden="true">
                    <MarketplaceIcon name={icon} />
                  </span>
                  <span className="svc-browse-name">{label(item.heading)}</span>
                  <MarketplaceIcon name="chevron" />
                </button>
              );
            })}
          </div>
        </>
      ) : null}
      {expertSelected && expertOptions ? (
        <div id="registration-services">{expertOptions}</div>
      ) : niche && tradesOpen ? (
        <fieldset className="registration-service-options" id="registration-services">
          <legend>{label(niche.heading)} — main service</legend>
          <div className="registration-trade-grid">
            {niche.choices.map((choice) => {
              const disabled = locked || loading || !available.has(choice.term);
              return (
                <label key={choice.term} className="registration-trade-choice">
                  <input
                    type="radio"
                    name="registration-main-service"
                    value={choice.term}
                    checked={category === choice.term}
                    disabled={disabled}
                    onChange={() => {
                      onServiceChange(choice.term);
                      setExpanded(false);
                      categoryTrigger.current?.focus();
                    }}
                  />
                  <span className="svc-browse-icon" aria-hidden="true">
                    <MarketplaceIcon name={serviceIcon(choice.label, 'tool')} />
                  </span>
                  <span>
                    {label(choice.label)}
                    {!loading && disabled ? <small>Coming soon</small> : null}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : null}
      {niche && category && !tradesOpen ? (
        <p className="registration-selected-service">
          Main service{' '}
          <strong>
            {label(niche.choices.find((choice) => choice.term === category)?.label ?? category)}
          </strong>
        </p>
      ) : null}
      {error ? (
        <p
          className="professional-error"
          role="alert"
          id="registration-service-error"
          tabIndex={-1}
        >
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
