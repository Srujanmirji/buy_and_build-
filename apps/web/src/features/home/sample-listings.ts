import type { FeaturedProperty } from './types';

/**
 * Stand-in listings for the homepage, until real ones can fill the row.
 *
 * The site has no listings worth featuring yet — the ones in the database are
 * test posts with no photos. A front page of "Form submit end to end" with a
 * grey placeholder tells a first visitor nothing about what the site is for,
 * so these fill the row instead.
 *
 * Three rules keep them from being a lie:
 *
 * - They retire themselves. FeaturedDiscovery shows real listings as soon as
 *   enough of them have a cover photo (SAMPLES_RETIRE_AT), so nobody has to
 *   remember to delete this file.
 * - They say so. Every card carries a "Sample listing" note, and links to the
 *   real search rather than to a listing page that does not exist.
 * - They borrow nobody's name. Invented projects with generic names, in the
 *   localities the site actually launches in — never a real developer's
 *   project with a price we made up.
 *
 * Homepage only. Every other page shows what the database holds.
 */
export const SAMPLES_RETIRE_AT = 4;

const LAKH = 100_000_00;
const CRORE = 100 * LAKH;

export const SAMPLE_PROPERTIES: FeaturedProperty[] = [
  {
    id: 'sample-skyline-residency',
    title: 'Skyline Residency',
    locality: 'Vidyanagar',
    city: 'Hubballi',
    pricePaise: 78 * LAKH,
    bedrooms: 3,
    areaSqft: 1450,
    propertyType: 'Buy',
    isVerified: false,
    imageUrl: '/lodha_bellevue.jpg',
    badge: 'For sale',
    href: '/properties',
    isSample: true,
  },
  {
    id: 'sample-lakeview-towers',
    title: 'Lakeview Towers',
    locality: 'Gokul Road',
    city: 'Hubballi',
    pricePaise: 54 * LAKH,
    bedrooms: 2,
    areaSqft: 1080,
    propertyType: 'Buy',
    isVerified: false,
    imageUrl: '/prestige_high_fields.jpg',
    badge: 'Ready to move',
    href: '/properties',
    isSample: true,
  },
  {
    id: 'sample-greenwood-villa',
    title: 'Greenwood Villa',
    locality: 'Navanagar',
    city: 'Hubballi',
    pricePaise: 1.6 * CRORE,
    bedrooms: 4,
    areaSqft: 2400,
    propertyType: 'Buy',
    isVerified: false,
    // The hero's own photograph. There are four real property photos for five
    // places on this page, so one repeats; this one never shares the screen
    // with the featured row, and the browser already has it from the hero.
    imageUrl: '/hero-architecture-828.webp',
    badge: 'New launch',
    href: '/properties',
    isSample: true,
  },
  {
    id: 'sample-central-business-square',
    title: 'Central Business Square',
    locality: 'Deshpande Nagar',
    city: 'Hubballi',
    pricePaise: 2.4 * CRORE,
    bedrooms: null,
    areaSqft: 3200,
    propertyType: 'Buy',
    isVerified: false,
    imageUrl: '/commercial_office_space.jpg',
    badge: 'Office space',
    href: '/properties',
    isSample: true,
  },
];
