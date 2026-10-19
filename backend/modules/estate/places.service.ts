import type { PlaceSummary, PlaceSummaryLink } from '@buybuild/contracts/types';

import { NotFoundError } from '../../src/http/app-error.js';
import { toPublicListing } from './estate.service.js';
import type { PlacesRepository } from './places.repository.js';

type Repository = Pick<
  PlacesRepository,
  'listCities' | 'listListings' | 'listLocalities' | 'summarise'
>;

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

/**
 * City and locality pages, generated from live listings and nothing else.
 *
 * Every number on these pages is computed here. Nothing is typed in by hand,
 * which is the point: the last price-trends box on this site showed Hyderabad
 * localities with invented figures to visitors in every other city.
 */
export class PlacesService {
  constructor(private readonly repository: Repository) {}

  async cities(): Promise<PlaceSummaryLink[]> {
    return this.repository.listCities(MIN_LISTINGS_FOR_PAGE);
  }

  async city(citySlug: string): Promise<PlaceSummary> {
    return this.place(citySlug, null);
  }

  async locality(citySlug: string, localitySlug: string): Promise<PlaceSummary> {
    return this.place(citySlug, localitySlug);
  }

  private async place(citySlug: string, localitySlug: string | null): Promise<PlaceSummary> {
    const summary = await this.repository.summarise(citySlug, localitySlug);

    // Not enough to deserve a page is the same answer as no such place: a
    // 404, so the URL is not indexed as a thin page and nothing is invented to
    // fill it.
    if (!summary || summary.total < MIN_LISTINGS_FOR_PAGE || !summary.city) {
      throw new NotFoundError('PLACE_NOT_FOUND', 'No page for that place yet');
    }

    const [rows, localities] = await Promise.all([
      this.repository.listListings(citySlug, localitySlug, LISTINGS_ON_PAGE),
      this.repository.listLocalities(citySlug, MIN_LISTINGS_FOR_PAGE),
    ]);

    return {
      city: summary.city,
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
