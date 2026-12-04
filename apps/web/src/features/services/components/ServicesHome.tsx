import { useState } from 'react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import {
  directorySections,
  groupHref,
  resultsHref,
  specificOptions,
  type DirectorySection,
} from '../catalogue-navigation';
import { DirectoryHero } from './DirectoryHero';
import { ExpertCatalogue } from './ExpertCatalogue';
import { serviceIcon } from '../service-icons';
import './services-browse.css';

function ServiceSection({ section }: { section: DirectorySection }) {
  const [selectedSlug, setSelectedSlug] = useState<string | undefined>();
  const selected = section.groups.find((group) => group.slug === selectedSlug);
  const options = selected ? specificOptions(selected) : [];
  const all = selected?.options.find((option) => option.all);
  const panelId = `choices-${section.slug}`;
  const selectedIndex = section.groups.findIndex((group) => group.slug === selectedSlug);
  const pointer = {
    '--pointer-desktop': `${((selectedIndex % 5) + 0.5) * 20}%`,
    '--pointer-tablet': `${(((selectedIndex % 3) + 0.5) * 100) / 3}%`,
    '--pointer-mobile': `${((selectedIndex % 2) + 0.5) * 50}%`,
  } as CSSProperties;
  return (
    <section
      className="svc-home-section svc-browse-section"
      aria-labelledby={`sec-${section.slug}`}
    >
      <div className="svc-browse-heading">
        <h2 id={`sec-${section.slug}`}>{section.heading === 'More' ? 'Other' : section.heading}</h2>
        <span className="svc-browse-count">{section.groups.length} categories</span>
      </div>
      <ul className="svc-browse-categories">
        {section.groups.map((group) => {
          const content = (
            <>
              <span className="svc-browse-icon" aria-hidden="true">
                <MarketplaceIcon name={group.icon} />
              </span>
              <span className="svc-browse-name">{group.heading}</span>
            </>
          );
          return (
            <li key={group.slug}>
              {specificOptions(group).length > 1 ? (
                <button
                  id={`category-${group.slug}`}
                  type="button"
                  className="svc-browse-category"
                  aria-pressed={selectedSlug === group.slug}
                  aria-expanded={selectedSlug === group.slug}
                  aria-controls={panelId}
                  onClick={() => {
                    setSelectedSlug(selectedSlug === group.slug ? undefined : group.slug);
                  }}
                >
                  {content}
                  <span className="svc-browse-chevron" aria-hidden="true">
                    <MarketplaceIcon name="chevron" />
                  </span>
                </button>
              ) : (
                <Link to={groupHref(group)} className="svc-browse-category">
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {selected ? (
        <div
          role="region"
          aria-labelledby={`category-${selected.slug}`}
          className="svc-browse-details svc-browse-connected"
          id={panelId}
          style={pointer}
        >
          <div className="svc-browse-heading">
            <div>
              <h3>{selected.heading}</h3>
              <p className="svc-browse-hint">Choose the kind of service you need.</p>
            </div>
            <div className="svc-browse-actions">
              {all ? (
                <Link className="svc-browse-all" to={resultsHref(selected, all)}>
                  All {selected.heading.toLowerCase()}
                </Link>
              ) : null}
              <button
                type="button"
                className="svc-browse-collapse"
                onClick={() => {
                  setSelectedSlug(undefined);
                  document.getElementById(`category-${selected.slug}`)?.focus();
                }}
                aria-label="Collapse services"
                aria-expanded={true}
                aria-controls={panelId}
              >
                <span>Collapse</span>
                <MarketplaceIcon name="chevron" />
              </button>
            </div>
          </div>
          <ul className="svc-browse-services" id={`services-${section.slug}`}>
            {options.map((option) => (
              <li key={option.id}>
                <Link to={resultsHref(selected, option)} className="svc-browse-service">
                  <span className="svc-browse-icon" aria-hidden="true">
                    <MarketplaceIcon name={serviceIcon(option.label, selected.icon)} />
                  </span>
                  <span className="svc-browse-service-name">{option.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

export function ServicesHome({ expert = false }: { expert?: boolean }) {
  return (
    <div className="services-reference svc-page">
      <div className="svc-hero-band">
        <DirectoryHero
          expert={expert}
          showCategories={false}
          onViewAll={() =>
            document
              .getElementById('service-sections')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }
        />
      </div>
      <div className="svc-home svc-icon-home" id="service-sections">
        {expert ? (
          <ExpertCatalogue />
        ) : (
          directorySections.map((section) => (
            <ServiceSection key={section.slug} section={section} />
          ))
        )}
      </div>
    </div>
  );
}
