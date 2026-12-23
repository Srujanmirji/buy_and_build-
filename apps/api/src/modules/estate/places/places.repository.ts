import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { CITY_PAGE_SLUGS } from '../../geo/city-names.js';
import { COVER_PHOTO_JOIN, SELECT_PUBLIC } from '../listings/listings.repository.js';
import { listingMedia, listings } from '../estate.schema.js';

/**
 * A place's address in a URL: "Gokul Road" → "gokul-road".
 *
 * Computed in SQL so a city with ten thousand listings is grouped by the
 * database, not pulled into memory to be slugged.
 *
 * ponytail: case and punctuation fold together ("Gokul Road", "gokul road."),
 * a locality's spelling does not ("Gokul Rd" is its own place), and a name with no ASCII
 * letters slugs to nothing and gets no page. A curated place table replaces
 * this when sellers pick their locality from a list instead of typing it.
 */
function slugOf(column: typeof listings.city | typeof listings.localityPublic): SQL<string> {
  return sql<string>`trim(both '-' from regexp_replace(lower(trim(${column})), '[^a-z0-9]+', '-', 'g'))`;
}

/**
 * One city, one address: "Bangalore" and "Bengaluru Urban" are both
 * "bengaluru". The table is written into the query, not sent beside it, so
 * Postgres sees the same expression in the select and the group by.
 */
const CITY_SLUG = sql<string>`coalesce(${sql.raw(`'${JSON.stringify(CITY_PAGE_SLUGS)}'`)}::jsonb ->> (lower(trim(${listings.state})) || '|' || ${slugOf(listings.city)}), ${slugOf(listings.city)})`;
const LOCALITY_SLUG = slugOf(listings.localityPublic);

const IS_LIVE = eq(listings.status, 'published');

function inPlace(citySlug: string, localitySlug: string | null) {
  return and(
    IS_LIVE,
    sql`${CITY_SLUG} = ${citySlug}`,
    localitySlug === null ? undefined : sql`${LOCALITY_SLUG} = ${localitySlug}`,
  );
}

export class PlacesRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * Every city with enough live listings to deserve a page, busiest first.
   *
   * The name shown is the spelling most sellers used, so one seller typing
   * "HUBBALLI" does not rename the city for everyone else.
   */
  async listCities(minimumListings: number) {
    return this.database
      .select({
        slug: CITY_SLUG,
        name: sql<string>`mode() within group (order by ${listings.city})`,
        total: sql<number>`count(*)::int`,
      })
      .from(listings)
      .where(and(IS_LIVE, sql`${CITY_SLUG} <> ''`))
      .groupBy(CITY_SLUG)
      .having(sql`count(*) >= ${minimumListings}`)
      .orderBy(sql`count(*) desc`, sql`2`);
  }

  /** The localities inside one city that have pages of their own. */
  async listLocalities(citySlug: string, minimumListings: number) {
    return this.database
      .select({
        slug: LOCALITY_SLUG,
        name: sql<string>`mode() within group (order by ${listings.localityPublic})`,
        total: sql<number>`count(*)::int`,
      })
      .from(listings)
      .where(and(inPlace(citySlug, null), sql`${LOCALITY_SLUG} <> ''`))
      .groupBy(LOCALITY_SLUG)
      .having(sql`count(*) >= ${minimumListings}`)
      .orderBy(sql`count(*) desc`, sql`2`);
  }

  /**
   * What a place's live listings add up to.
   *
   * Medians, not means: one ₹40 crore bungalow should not make a street of
   * two-bedroom flats look expensive. Each comes with the number of listings
   * it was worked out from, so the page can decline to show a median of two.
   *
   * Price per square foot only counts sales that gave a built-up, super built-up or carpet area; a sale
   * without one says nothing about the rate.
   */
  async summarise(citySlug: string, localitySlug: string | null) {
    const area = sql`coalesce(${listings.builtUpAreaSqft}, ${listings.superBuiltUpAreaSqft}, ${listings.carpetAreaSqft})`;
    const pricePerSqft = sql`${listings.salePricePaise}::numeric / ${area}`;
    const isPricedSale = sql`${listings.purpose} = 'sale' and ${area} is not null and ${listings.salePricePaise} is not null`;

    const [row] = await this.database
      .select({
        city: sql<string | null>`mode() within group (order by ${listings.city})`,
        locality: sql<string | null>`mode() within group (order by ${listings.localityPublic})`,
        total: sql<number>`count(*)::int`,
        saleCount: sql<number>`count(*) filter (where ${listings.purpose} = 'sale')::int`,
        rentCount: sql<number>`count(*) filter (where ${listings.purpose} = 'rent')::int`,
        medianPricePerSqftPaise: sql<number | null>`round(percentile_cont(0.5) within group (order by ${pricePerSqft}) filter (where ${isPricedSale}))::bigint`,
        pricePerSqftSampleSize: sql<number>`count(*) filter (where ${isPricedSale})::int`,
        medianMonthlyRentPaise: sql<number | null>`round(percentile_cont(0.5) within group (order by ${listings.monthlyRentPaise}) filter (where ${listings.purpose} = 'rent' and ${listings.monthlyRentPaise} is not null))::bigint`,
        rentSampleSize: sql<number>`count(*) filter (where ${listings.purpose} = 'rent' and ${listings.monthlyRentPaise} is not null)::int`,
      })
      .from(listings)
      .where(inPlace(citySlug, localitySlug));

    return row ?? null;
  }

  /** The place's newest live listings, in the same public shape as search. */
  async listListings(citySlug: string, localitySlug: string | null, limit: number) {
    return this.database
      .select(SELECT_PUBLIC)
      .from(listings)
      .leftJoin(listingMedia, and(eq(listingMedia.listingId, listings.id), COVER_PHOTO_JOIN))
      .where(inPlace(citySlug, localitySlug))
      .orderBy(desc(listings.publishedAt))
      .limit(limit);
  }

  // ── The sitemap ──────────────────────────────────────────────────────────

  /**
   * Every published listing's code and when it last changed.
   *
   * ponytail: one sitemap file holds 50,000 URLs. Past ~45,000 listings this
   * needs to become a sitemap index of several files.
   */
  async listSitemapListings(limit: number) {
    return this.database
      .select({ listingCode: listings.listingCode, updatedAt: listings.updatedAt })
      .from(listings)
      .where(IS_LIVE)
      .orderBy(desc(listings.updatedAt))
      .limit(limit);
  }

  /**
   * Every city and locality with a page, and when one of its listings last
   * changed — the same threshold the pages themselves use, so the sitemap
   * never lists a URL that answers 404.
   */
  async listSitemapPlaces(minimumListings: number) {
    const lastChange = sql<Date>`max(${listings.updatedAt})`;

    const [cities, localities] = await Promise.all([
      this.database
        .select({ citySlug: CITY_SLUG, updatedAt: lastChange })
        .from(listings)
        .where(and(IS_LIVE, sql`${CITY_SLUG} <> ''`))
        .groupBy(CITY_SLUG)
        .having(sql`count(*) >= ${minimumListings}`),
      this.database
        .select({ citySlug: CITY_SLUG, localitySlug: LOCALITY_SLUG, updatedAt: lastChange })
        .from(listings)
        .where(and(IS_LIVE, sql`${CITY_SLUG} <> ''`, sql`${LOCALITY_SLUG} <> ''`))
        .groupBy(CITY_SLUG, LOCALITY_SLUG)
        .having(sql`count(*) >= ${minimumListings}`),
    ]);

    return { cities, localities };
  }
}
