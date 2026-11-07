import { and, asc, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { BadRequestError } from '../../platform/http/app-error.js';
import { serviceCategories, providers } from './trades.schema.js';
import { serviceTypeAliases } from '@buybuild/contracts/service-taxonomy';

export interface ProviderSearch {
  /** Comma-separated area names inside the chosen city, e.g. "Dharwad Saptapur". */
  area?: string;
  category?: string;
  city?: string;
  maxPricePaise?: number;
  minPricePaise?: number;
  limit?: number;
  /** Rows to skip, for the next page. */
  offset?: number;
  q?: string;
  sort?: 'rating' | 'experience' | 'recent' | 'lowest_rating';
}

/**
 * The only columns a stranger may see.
 *
 * Same rule as the public listing search: no postedByUserId, no referral code,
 * no contact details. A directory that hands out a tradesperson's phone number
 * to anyone who loads the page has given away the thing the business is built
 * on charging for.
 */
const SELECT_PUBLIC = {
  id: providers.id,
  listingCode: providers.listingCode,
  businessName: providers.businessName,
  category: providers.category,
  about: providers.about,
  locality: providers.locality,
  city: providers.city,
  pincode: providers.pincode,
  experienceYears: providers.experienceYears,
  projectsCompleted: providers.projectsCompleted,
  ratingSum: providers.ratingSum,
  ratingCount: providers.ratingCount,
  isVerified: providers.isVerified,
  publishedAt: providers.publishedAt,
};

export interface NewProvider {
  about?: string;
  businessName: string;
  category: string;
  city: string;
  experienceYears?: number;
  locality: string;
  pincode?: string;
  postedByUserId: string;
  projectsCompleted?: number;
}

export class TradesRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async searchPublished(filters: ProviderSearch) {
    const minimumServiceRate = sql<number | null>`(
      select min(o.price_paise)
      from trades.service_offerings o
      join trades.service_definitions d on d.id = o.service_id
      where o.provider_id = ${providers.id}
        and o.is_active = true
        and d.is_active = true
    )`;
    const where = and(
      eq(providers.status, 'published'),
      sql`${providers.category} <> 'expert_advisory'`,
      // Same as listings: the picker gives a district, the provider typed a
      // city, and a city sits inside a district.
      filters.city
        ? or(
            ...filters.city.split(',').map((city) =>
              or(
                ilike(providers.city, city.trim()),
                sql`exists (
              select 1 from geo.pincodes gp
              where gp.pincode = ${providers.pincode} and gp.district ilike ${city.trim()}
            )`,
              ),
            ),
          )
        : undefined,
      // An area is an India Post name such as "Dharwad Saptapur". It matches
      // a provider whose pincode lists it, or whose own typed locality
      // ("Saptapur") is part of it.
      filters.area
        ? or(
            ...filters.area.split(',').map((area) => {
              const name = area.trim();
              return or(
                sql`(${providers.locality} <> '' and ${name} ilike '%' || ${providers.locality} || '%')`,
                sql`exists (
              select 1 from geo.pincodes gp
              where gp.pincode = ${providers.pincode} and ${name} ilike any (gp.localities)
            )`,
              );
            }),
          )
        : undefined,
      filters.minPricePaise === undefined
        ? undefined
        : sql`${minimumServiceRate} >= ${filters.minPricePaise}`,
      filters.maxPricePaise === undefined
        ? undefined
        : sql`${minimumServiceRate} <= ${filters.maxPricePaise}`,
      filters.category
        ? or(
            inArray(
              providers.category,
              filters.category
                .split(',')
                .flatMap((category) => serviceTypeAliases(category.trim())),
            ),
            ...filters.category.split(',').map(
              (category) => sql`exists (
              select 1 from trades.service_offerings so
              join trades.service_definitions sd on sd.id = so.service_id
              where so.provider_id = ${providers.id} and so.is_active = true
                and sd.is_active = true and sd.id = ${category.trim()}
            )`,
            ),
            ...filters.category.split(',').map((category) => {
              const phrase = category.trim().replaceAll('_', ' ');
              return or(
                ilike(providers.businessName, `%${phrase}%`),
                ilike(providers.about, `%${phrase}%`),
              );
            }),
          )
        : sql`${providers.category} <> 'expert_advisory'`,
      filters.q
        ? or(
            ilike(providers.businessName, `%${filters.q}%`),
            ilike(providers.locality, `%${filters.q}%`),
          )
        : undefined,
    );

    /**
     * Ranked by average rating, not by the sum.
     *
     * Sorting on ratingSum would put a provider with fifty three-star reviews
     * above one with ten fives. nullif guards the divide for anyone not yet
     * rated, and they sort last rather than first.
     */
    const averageRating = sql`${providers.ratingSum}::numeric / nullif(${providers.ratingCount}, 0)`;
    const orderBy =
      filters.sort === 'lowest_rating'
        ? sql`${averageRating} asc nulls last`
        : filters.sort === 'experience'
          ? desc(providers.experienceYears)
          : filters.sort === 'recent'
            ? desc(providers.publishedAt)
            : sql`${averageRating} desc nulls last`;

    const [rows, [totals]] = await Promise.all([
      this.database
        .select(SELECT_PUBLIC)
        .from(providers)
        .where(where)
        // The id breaks ties. Without it, two businesses on the same rating can
        // swap places between requests, and paging repeats one and skips the other.
        .orderBy(orderBy, asc(providers.id))
        .limit(Math.min(filters.limit ?? 24, 60))
        .offset(filters.offset ?? 0),
      this.database.select({ value: count() }).from(providers).where(where),
    ]);

    return { rows, total: totals?.value ?? 0 };
  }

  /**
   * Lists a business.
   *
   * Live immediately, like property listings: a tradesperson does not wait in a
   * queue to be findable. `reviewedAt` staying null is what marks it as not yet
   * checked, and `isVerified` stays false until somebody actually verifies
   * them — publishing is not the same as vouching for them.
   */
  async create(input: NewProvider) {
    const category = await this.database
      .select()
      .from(serviceCategories)
      .where(and(eq(serviceCategories.slug, input.category), eq(serviceCategories.isActive, true)))
      .limit(1);
    if (!category.length)
      throw new BadRequestError('INVALID_CATEGORY', 'Choose an active service category.');
    const [row] = await this.database
      .insert(providers)
      .values({
        listingCode: `SRV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`,
        postedByUserId: input.postedByUserId,
        businessName: input.businessName,
        category: input.category,
        about: input.about ?? '',
        locality: input.locality,
        city: input.city,
        pincode: input.pincode,
        experienceYears: input.experienceYears ?? 0,
        projectsCompleted: input.projectsCompleted ?? 0,
        status: 'published',
        publishedAt: new Date(),
      })
      .returning(SELECT_PUBLIC);

    if (!row) throw new Error('Provider insert returned no row');
    return row;
  }

  /** Everything this user has listed, whatever its status. */
  async listForUser(userId: string, limit = 50) {
    return this.database
      .select(SELECT_PUBLIC)
      .from(providers)
      .where(eq(providers.postedByUserId, userId))
      .orderBy(desc(providers.createdAt))
      .limit(limit);
  }

  /** One business per person per trade — the guard against listing spam. */
  async findByOwnerAndCategory(userId: string, category: string) {
    const [row] = await this.database
      .select({ listingCode: providers.listingCode })
      .from(providers)
      .where(and(eq(providers.postedByUserId, userId), eq(providers.category, category)))
      .limit(1);

    return row ?? null;
  }

  async findPublishedByCode(listingCode: string) {
    const [row] = await this.database
      .select(SELECT_PUBLIC)
      .from(providers)
      .where(and(eq(providers.listingCode, listingCode), eq(providers.status, 'published')))
      .limit(1);

    return row ?? null;
  }

  /** What a contact reveal needs: the business name and who posted it. Published only. */
  async findContactSubject(listingCode: string) {
    const [row] = await this.database
      .select({
        code: providers.listingCode,
        name: providers.businessName,
        ownerUserId: providers.postedByUserId,
      })
      .from(providers)
      .where(and(eq(providers.listingCode, listingCode), eq(providers.status, 'published')))
      .limit(1);

    return row ?? null;
  }

  /** Every provider code this user has posted, whatever its status. Unpaged on purpose. */
  async listCodesPostedBy(userId: string): Promise<string[]> {
    const rows = await this.database
      .select({ code: providers.listingCode })
      .from(providers)
      .where(eq(providers.postedByUserId, userId));

    return rows.map((row) => row.code);
  }

  /** Distinct categories that actually have someone in them. */
  async listCategoriesInUse() {
    return this.database
      .select({ category: providers.category, total: count() })
      .from(providers)
      .where(eq(providers.status, 'published'))
      .groupBy(providers.category)
      .orderBy(asc(providers.category));
  }
}
