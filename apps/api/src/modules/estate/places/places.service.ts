import type { PlaceSummary, PlaceSummaryLink, Sitemap } from '@buybuild/contracts/types';

import { NotFoundError } from '../../../platform/http/app-error.js';
import { cityForSlug } from '../../geo/city-names.js';
import { toPublicListing } from '../listings/listings.service.js';
import type { PlacesRepository } from './places.repository.js';

type Repository = Pick<
  PlacesRepository,
  | 'listCities'
  | 'listListings'
  | 'listLocalities'
  | 'listSitemapListings'
  | 'listSitemapPlaces'
  | 'summarise'
>;

/** Leaves room in one 50,000-URL sitemap file for places and static pages. */
const SITEMAP_LISTING_LIMIT = 45_000;

/**
 * How many live listings a place needs before it gets a page.
 *
 * Below this a page is a thin page: a heading, one card and a lot of nothing.
 * For a buyer that is a dead end, and for a search engine it is the signal
 * that gets a whole site's pages discounted. The research behind this plan
 * says it plainly — pages appear only once a locality has enough real
 * listings.
 */
export const MIN_LISTINGS_FOR_PAGE = 3;

/** A median of two listings is an anecdote, not a rate. */
export const MIN_SAMPLE_FOR_MEDIAN = 3;

/** Enough to be worth reading on the page; the search has the rest. */
const LISTINGS_ON_PAGE = 24;

const NO_LISTINGS = {
  locality: null,
  localitySlug: null,
  total: 0,
  saleCount: 0,
  rentCount: 0,
  medianPricePerSqftPaise: null,
  medianMonthlyRentPaise: null,
  listings: [],
  localities: [],
} satisfies Partial<PlaceSummary>;

/** The shared name at a city's own address, or the spelling most sellers used for any other town. */
function cityName(citySlug: string, mostUsed: string): string {
  const shared = cityForSlug(citySlug);
  return shared?.slug === citySlug ? shared.name : mostUsed;
}

/**
 * City and locality pages, generated from live listings and nothing else.
 *
 * Every number on these pages is computed here. Nothing is typed in by hand,
 * which is the point: the last price-trends box on this site showed Hyderabad
 * localities with invented figures to visitors in every other city.
 */
export class PlacesService {
  constructor(private readonly repository: Repository) {}

  /**
   * What the website's sitemap lists: the URLs a crawler should know about,
   * and when each last changed. Nothing here is a page that answers 404.
   */
  async sitemap(): Promise<Sitemap> {
    const [listingRows, places] = await Promise.all([
      this.repository.listSitemapListings(SITEMAP_LISTING_LIMIT),
      this.repository.listSitemapPlaces(MIN_LISTINGS_FOR_PAGE),
    ]);

    const iso = (value: Date | string) => new Date(value).toISOString();

    return {
      listings: listingRows.map((row) => ({
        listingCode: row.listingCode,
        updatedAt: iso(row.updatedAt),
      })),
      places: [
        ...places.cities.map((row) => ({
          citySlug: row.citySlug,
          localitySlug: null,
          updatedAt: iso(row.updatedAt),
        })),
        ...places.localities.map((row) => ({
          citySlug: row.citySlug,
          localitySlug: row.localitySlug,
          updatedAt: iso(row.updatedAt),
        })),
      ],
    };
  }

  async cities(): Promise<PlaceSummaryLink[]> {
    const cities = await this.repository.listCities(MIN_LISTINGS_FOR_PAGE);
    return cities.map((city) => ({ ...city, name: cityName(city.slug, city.name) }));
  }

  async city(citySlug: string): Promise<PlaceSummary> {
    return this.page(citySlug, null);
  }

  /** For a page that only links to the city's localities: having none is an ordinary answer there. */
  async cityOrEmpty(citySlug: string): Promise<PlaceSummary> {
    return (await this.find(citySlug, null)) ?? { ...NO_LISTINGS, city: citySlug, citySlug };
  }

  async locality(citySlug: string, localitySlug: string): Promise<PlaceSummary> {
    return this.page(citySlug, localitySlug);
  }

  private async page(citySlug: string, localitySlug: string | null): Promise<PlaceSummary> {
    const place = await this.find(citySlug, localitySlug);
    if (!place) throw new NotFoundError('PLACE_NOT_FOUND', 'No page for that place yet');
    return place;
  }

  /**
   * The place at this address, or else at the address of the city it is an old
   * spelling of. A name that is also a town in another state is not followed:
   * that town may only be short of listings.
   */
  private async find(citySlug: string, localitySlug: string | null): Promise<PlaceSummary | null> {
    const found = await this.summary(citySlug, localitySlug);
    const shared = cityForSlug(citySlug)?.slug;
    return found || !shared || shared === citySlug ? found : this.summary(shared, localitySlug);
  }

  private async summary(citySlug: string, localitySlug: string | null): Promise<PlaceSummary | null> {
    const summary = await this.repository.summarise(citySlug, localitySlug);

    // Not enough to deserve a page is the same answer as no such place: a
    // 404, so the URL is not indexed as a thin page and nothing is invented to
    // fill it.
    if (!summary || summary.total < MIN_LISTINGS_FOR_PAGE || !summary.city) return null;

    const [rows, localities] = await Promise.all([
      this.repository.listListings(citySlug, localitySlug, LISTINGS_ON_PAGE),
      this.repository.listLocalities(citySlug, MIN_LISTINGS_FOR_PAGE),
    ]);

    return {
      city: cityName(citySlug, summary.city),
      citySlug,
      locality: localitySlug === null ? null : summary.locality,
      localitySlug,
      total: summary.total,
      saleCount: summary.saleCount,
      rentCount: summary.rentCount,
      medianPricePerSqftPaise:
        summary.pricePerSqftSampleSize >= MIN_SAMPLE_FOR_MEDIAN &&
        summary.medianPricePerSqftPaise !== null
          ? Number(summary.medianPricePerSqftPaise)
          : null,
      medianMonthlyRentPaise:
        summary.rentSampleSize >= MIN_SAMPLE_FOR_MEDIAN && summary.medianMonthlyRentPaise !== null
          ? Number(summary.medianMonthlyRentPaise)
          : null,
      listings: rows.map(toPublicListing),
      // A locality page links to its neighbours, not to itself.
      localities: localities.filter((place) => place.slug !== localitySlug),
    };
  }
}
