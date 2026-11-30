import { useState } from 'react';
import { Link } from 'react-router';
import {
  directorySections,
  groupHref,
  resultsHref,
  specificOptions,
  type DirectorySection,
} from '../catalogue-navigation';
import { DirectoryHero } from './DirectoryHero';
import { ExpertCatalogue } from './ExpertCatalogue';
import { serviceCover } from '../service-covers';
import './services-browse.css';

function ServiceSection({ section }: { section: DirectorySection }) {
  const [expanded, setExpanded] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState(
    section.groups.find((group) => specificOptions(group).length > 1)?.slug,
  );
  const [servicesExpanded, setServicesExpanded] = useState(false);
  const selected = section.groups.find((group) => group.slug === selectedSlug);
  const options = selected ? specificOptions(selected) : [];
  const all = selected?.options.find((option) => option.all);
  const groups = expanded ? section.groups : section.groups.slice(0, 3);
  const panelId = `choices-${section.slug}`;

  return (
    <section
      className="svc-home-section svc-browse-section"
      aria-labelledby={`sec-${section.slug}`}
    >
      <div className="svc-browse-heading">
        <h2 id={`sec-${section.slug}`}>{section.heading}</h2>
        {section.groups.length > 3 ? (
          <button
            type="button"
            className="svc-browse-more"
            aria-expanded={expanded}
            aria-controls={`categories-${section.slug}`}
            onClick={() => {
              if (
                expanded &&
                !section.groups.slice(0, 3).some((group) => group.slug === selectedSlug)
              ) {
                setSelectedSlug(
                  section.groups.slice(0, 3).find((group) => specificOptions(group).length > 1)
                    ?.slug,
                );
                setServicesExpanded(false);
              }
              setExpanded(!expanded);
            }}
          >
            {expanded ? 'Show fewer categories' : `View all ${section.groups.length} categories`}
            <span aria-hidden="true">{expanded ? ' −' : ' +'}</span>
          </button>
        ) : null}
      </div>
      <ul className="svc-browse-categories" id={`categories-${section.slug}`}>
        {groups.map((group) => {
          const content = (
            <>
              <span className="svc-browse-visual" aria-hidden="true">
                <img
                  src={serviceCover(group.slug)}
                  alt=""
                  loading="lazy"
                  width="480"
                  height="270"
                />
              </span>
              <span className="svc-browse-name">{group.heading}</span>
            </>
          );
          return (
            <li key={group.slug}>
              {specificOptions(group).length > 1 ? (
                <button
                  type="button"
                  className="svc-browse-category"
                  aria-pressed={selectedSlug === group.slug}
                  aria-controls={panelId}
                  onClick={() => {
                    setSelectedSlug(group.slug);
                    setServicesExpanded(false);
                  }}
                >
                  {content}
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
        <div className="svc-browse-details" id={panelId}>
          <div className="svc-browse-heading">
            <h3>Explore {selected.heading}</h3>
            {all ? (
              <Link className="svc-browse-all" to={resultsHref(selected, all)}>
                All {selected.heading.toLowerCase()}
              </Link>
            ) : null}
          </div>
          <ul className="svc-browse-services" id={`services-${section.slug}`}>
            {(servicesExpanded ? options : options.slice(0, 6)).map((option) => (
              <li key={option.id}>
                <Link to={resultsHref(selected, option)} className="svc-browse-service">
                  <img
                    className="svc-browse-service-cover"
                    src={serviceCover(selected.slug, option.label)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    width="320"
                    height="200"
                  />
                  <span className="svc-browse-service-name">{option.label}</span>
                </Link>
              </li>
            ))}
          </ul>
          {options.length > 6 ? (
            <button
              type="button"
              className="svc-browse-more svc-browse-services-more"
              aria-expanded={servicesExpanded}
              aria-controls={`services-${section.slug}`}
              onClick={() => setServicesExpanded(!servicesExpanded)}
            >
              {servicesExpanded ? 'Show fewer services' : `View all ${options.length} services`}
              <span aria-hidden="true">{servicesExpanded ? ' −' : ' +'}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** Catalogue choices expand vertically; service links retain their filter IDs. */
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
      <div className="svc-home" id="service-sections">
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
