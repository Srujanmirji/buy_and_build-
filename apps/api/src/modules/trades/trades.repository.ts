import { and, asc, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { withFreshCode } from '../../platform/database/unique-code.js';
import { BadRequestError } from '../../platform/http/app-error.js';
import { serviceTypeAliases } from '@buybuild/contracts/service-taxonomy';
import { providerInterests, serviceCategories, providers } from './trades.schema.js';

export interface ProviderSearch {
  /** Comma-separated area names inside the chosen city, e.g. "Dharwad Saptapur". */
  area?: string;
  category?: string;
  city?: string;
  maxPricePaise?: number;
  minPricePaise?: number;
  /** Lowest average rating, 1 to 5. Providers nobody has rated are left out. */
  minRating?: number;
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
  alsoCategories: providers.alsoCategories,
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
  /** Other active categories it also does; checked here, as the main one is. */
  alsoCategories?: string[];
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
      filters.minRating === undefined
        ? undefined
        : sql`${providers.ratingCount} > 0 and ${providers.ratingSum}::numeric / ${providers.ratingCount} >= ${filters.minRating}`,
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
            // A sub-service the business also does, beside its main one.
            sql`${providers.alsoCategories} && ARRAY[${sql.join(
              filters.category
                .split(',')
                .flatMap((category) => serviceTypeAliases(category.trim()))
                .map((term) => sql`${term}`),
              sql`, `,
            )}]::text[]`,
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
    const also = input.alsoCategories ?? [];
    if (also.length) {
      const known = await this.database
        .select({ slug: serviceCategories.slug })
        .from(serviceCategories)
        .where(and(inArray(serviceCategories.slug, also), eq(serviceCategories.isActive, true)));
      if (known.length !== also.length)
        throw new BadRequestError(
          'INVALID_CATEGORY',
          'Choose active service categories for the other services you do.',
        );
    }
    return withFreshCode('SRV', async (listingCode) => {
      const [row] = await this.database
        .insert(providers)
        .values({
          listingCode,
          postedByUserId: input.postedByUserId,
          businessName: input.businessName,
          category: input.category,
          alsoCategories: also,
          about: input.about ?? '',
          locality: input.locality,
          city: input.city,
          pincode: input.pincode,
          experienceYears: input.experienceYears ?? 0,
          projectsCompleted: input.projectsCompleted ?? 0,
          status: 'published',
          publishedAt: new Date(),
        })
        .onConflictDoNothing({ target: providers.listingCode })
        .returning(SELECT_PUBLIC);
      return row;
    });
  }

  /** Everything this user has listed, whatever its status. */
  async listForUser(userId: string, limit = 50) {
    return this.database
      .select({ ...SELECT_PUBLIC, status: providers.status, reviewerFeedback: providers.reviewerFeedback })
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

  /**
   * Published providers per category in one city, in a single grouped query —
   * the group page's counts, never one request per tile. The city matches the
   * way search matches it, so a count and the results it leads to agree.
   */
  async countByCategory(city: string) {
    const rows = await this.database
      .select({ category: providers.category, total: count() })
      .from(providers)
      .where(
        and(
          eq(providers.status, 'published'),
          or(
            ilike(providers.city, city),
            sql`exists (
              select 1 from geo.pincodes gp
              where gp.pincode = ${providers.pincode} and gp.district ilike ${city}
            )`,
          ),
        ),
      )
      .groupBy(providers.category);

    return rows.map((row) => ({ category: row.category, total: Number(row.total) }));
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

  /** Records "I'm interested". Showing interest again refreshes the service and the time. */
  async recordInterest(input: {
    providerId: string;
    userId: string;
    service: string;
    area: string | null;
  }) {
    await this.database
      .insert(providerInterests)
      .values({ ...input, createdAt: new Date() })
      .onConflictDoUpdate({
        target: [providerInterests.providerId, providerInterests.userId],
        set: { service: input.service, area: input.area, createdAt: new Date() },
      });
  }

  /** The id, owner and status a published provider needs to accept interest. */
  async findInterestTarget(listingCode: string) {
    const [row] = await this.database
      .select({ id: providers.id, ownerUserId: providers.postedByUserId })
      .from(providers)
      .where(and(eq(providers.listingCode, listingCode), eq(providers.status, 'published')))
      .limit(1);

    return row ?? null;
  }

  /** One of this user's own businesses, whatever its status. */
  async findOwnedByCode(userId: string, listingCode: string) {
    const [row] = await this.database
      .select({ id: providers.id })
      .from(providers)
      .where(and(eq(providers.listingCode, listingCode), eq(providers.postedByUserId, userId)))
      .limit(1);

    return row ?? null;
  }

  /**
   * Interest in the last 30 days for many providers at once — one query for a
   * whole page of results, never one per card.
   */
  async countRecentInterest(providerIds: string[], since: Date) {
    if (providerIds.length === 0) return new Map<string, number>();
    const rows = await this.database
      .select({ providerId: providerInterests.providerId, total: count() })
      .from(providerInterests)
      .where(
        and(
          inArray(providerInterests.providerId, providerIds),
          sql`${providerInterests.createdAt} >= ${since}`,
        ),
      )
      .groupBy(providerInterests.providerId);

    return new Map(rows.map((row) => [row.providerId, Number(row.total)]));
  }

  /**
   * Everything the owner's summary needs from the last 60 days. Who the people
   * are is deliberately not selected.
   */
  async listInterestSince(providerId: string, since: Date) {
    return this.database
      .select({
        service: providerInterests.service,
        area: providerInterests.area,
        createdAt: providerInterests.createdAt,
      })
      .from(providerInterests)
      .where(
        and(
          eq(providerInterests.providerId, providerId),
          sql`${providerInterests.createdAt} >= ${since}`,
        ),
      )
      .orderBy(desc(providerInterests.createdAt))
      .limit(5000);
  }

  /** The businesses a customer showed interest in, newest first. */
  async listInterestsForUser(userId: string, limit = 50) {
    return this.database
      .select({
        listingCode: providers.listingCode,
        businessName: providers.businessName,
        category: providers.category,
        service: providerInterests.service,
        createdAt: providerInterests.createdAt,
      })
      .from(providerInterests)
      .innerJoin(providers, eq(providers.id, providerInterests.providerId))
      .where(eq(providerInterests.userId, userId))
      .orderBy(desc(providerInterests.createdAt))
      .limit(limit);
  }
}
