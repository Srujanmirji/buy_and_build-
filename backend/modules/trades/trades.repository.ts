import { and, asc, count, desc, eq, ilike, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { providers } from './trades.schema.js';

export interface ProviderSearch {
  category?: (typeof providers.category.enumValues)[number];
  city?: string;
  limit?: number;
  q?: string;
  sort?: 'rating' | 'experience' | 'recent';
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

export class TradesRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async searchPublished(filters: ProviderSearch) {
    const where = and(
      eq(providers.status, 'published'),
      filters.city ? ilike(providers.city, filters.city) : undefined,
      filters.category ? eq(providers.category, filters.category) : undefined,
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
      filters.sort === 'experience'
        ? desc(providers.experienceYears)
        : filters.sort === 'recent'
          ? desc(providers.publishedAt)
          : sql`${averageRating} desc nulls last`;

    const [rows, [totals]] = await Promise.all([
      this.database
        .select(SELECT_PUBLIC)
        .from(providers)
        .where(where)
        .orderBy(orderBy)
        .limit(Math.min(filters.limit ?? 24, 60)),
      this.database.select({ value: count() }).from(providers).where(where),
    ]);

    return { rows, total: totals?.value ?? 0 };
  }

  async findPublishedByCode(listingCode: string) {
    const [row] = await this.database
      .select(SELECT_PUBLIC)
      .from(providers)
      .where(and(eq(providers.listingCode, listingCode), eq(providers.status, 'published')))
      .limit(1);

    return row ?? null;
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
