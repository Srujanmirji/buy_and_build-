import { and, asc, count, desc, eq, ilike, inArray, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { searchWords } from '../../platform/database/search-words.js';
import { withFreshCode } from '../../platform/database/unique-code.js';
import { BadRequestError, ConflictError, NotFoundError, UnauthorizedError } from '../../platform/http/app-error.js';
import { serviceTypeAliases } from '@buybuild/contracts/service-taxonomy';
import { inCity } from '../geo/city-names.js';
import { lockActiveAccounts } from '../identity/account-lock.js';
import type { Executor } from '../notifications/notifications.repository.js';
import { closeProviderWork, type ErasureNotifier } from './account-erasure.js';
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

const PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 60;

/** Bounded here, where every caller passes: Drizzle drops a LIMIT below 0 and returns every row. */
function pageSize(limit: number | undefined): number {
  const isUsable = limit !== undefined && Number.isInteger(limit) && limit >= 1;
  return isUsable ? Math.min(limit, MAX_PAGE_SIZE) : PAGE_SIZE;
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

/** A business as its owner sees it: the public columns, where it stands, and our team's last word. */
const SELECT_OWN = {
  ...SELECT_PUBLIC,
  status: providers.status,
  reviewerFeedback: providers.reviewerFeedback,
};

/** Where each owner action may start, and where it takes the business. Unlisting is separate. */
const OWNER_MOVES = {
  pause: { from: ['published'], to: 'unavailable' },
  resume: { from: ['unavailable'], to: 'published' },
  // Only a business our team paused; the owner has fixed it and wants it looked at.
  request_review: { from: ['paused'], to: 'pending_review' },
} as const;

export type OwnerMove = keyof typeof OWNER_MOVES;

/** An owner can edit a business in these; an unlisted one is gone. */
const EDITABLE = ['published', 'unavailable', 'paused', 'pending_review'] as const;

export type ProviderEdit = Partial<
  Pick<
    NewProvider,
    | 'about'
    | 'alsoCategories'
    | 'businessName'
    | 'city'
    | 'experienceYears'
    | 'locality'
    | 'pincode'
    | 'projectsCompleted'
  >
>;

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

/** The foreign key from a business's pincode to the ones India Post knows. */
const PINCODE_FK = 'providers_pincode_pincodes_pincode_fk';

/**
 * Turns the pincode foreign key's refusal into a 400. Left alone it surfaces
 * as a 500; the constraint is the authority on which pincodes exist, so trades
 * needn't read geo's tables to check first. Anything else is rethrown as is.
 */
function refuseUnknownPincode(error: unknown, pincode: string | undefined): never {
  // Drizzle wraps the driver's error; the Postgres code is on the cause.
  for (let cause: unknown = error; cause instanceof Error; cause = cause.cause) {
    const { code, constraint } = cause as { code?: string; constraint?: string };
    if (code === '23503' && constraint === PINCODE_FK)
      throw new BadRequestError('UNKNOWN_PINCODE', `${pincode} is not a pincode we recognise.`);
  }
  throw error;
}

/**
 * The categories a typed word names, as an array of slugs. Takes one of
 * searchWords' patterns.
 *
 * People type the person ("painter") and the category is often the work
 * ("Painting"), so the ending is dropped from a word long enough to spare it.
 */
function categoriesNamed(word: string): SQL {
  const stem = word.replace(/^%(.{4,}?)(?:er|or|ing)?s?%$/, '%$1%');
  return sql`array(
    select sc.slug from trades.service_categories sc
    where sc.name ilike ${stem} or replace(sc.slug, '_', ' ') ilike ${stem}
  )`;
}

/** Words that join a trade to a place: "plumbers in Hubballi". */
const JOINING_WORDS = new Set(['at', 'for', 'in', 'near']);

/** What was typed without its joining words, unless there is nothing else. */
function withoutJoiningWords(typed: string): string {
  const kept = typed.split(/[\s,]+/).filter((word) => !JOINING_WORDS.has(word.toLowerCase()));
  return kept.join(' ').trim() || typed;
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
            ...filters.city
              .split(',')
              .map((city) => inCity(providers.city, providers.pincode, city)),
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
      // Every word must be somewhere: in the name, the area, the city, the
      // description or a trade the business does. "plumber gokul road" and
      // "plumbers in hubli" both name a trade and a place.
      ...searchWords(withoutJoiningWords(filters.q ?? '')).map((word) => {
        const trades = categoriesNamed(word);
        // The word itself, out of its pattern.
        const typed = word.slice(1, -1).replace(/\\([\\%_])/g, '$1');
        return or(
          ilike(providers.businessName, word),
          ilike(providers.locality, word),
          ilike(providers.about, word),
          sql`${providers.category} = any (${trades})`,
          sql`${providers.alsoCategories} && ${trades}`,
          ilike(providers.city, word),
          inCity(providers.city, providers.pincode, typed),
        );
      }),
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
        .limit(pageSize(filters.limit))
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
    await this.assertActiveCategories(also);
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
        .returning(SELECT_PUBLIC)
        .catch((error: unknown) => refuseUnknownPincode(error, input.pincode));
      return row;
    });
  }

  /** The other services a business does: each must be an active category, given once. */
  async assertActiveCategories(slugs: string[]): Promise<void> {
    if (!slugs.length) return;
    const known = await this.database
      .select({ slug: serviceCategories.slug })
      .from(serviceCategories)
      .where(and(inArray(serviceCategories.slug, slugs), eq(serviceCategories.isActive, true)));
    if (known.length !== slugs.length)
      throw new BadRequestError(
        'INVALID_CATEGORY',
        'Choose active service categories for the other services you do.',
      );
  }

  /**
   * Edits one of the owner's businesses where it stands: its status never
   * changes, so a business our team paused stays paused. `editedAt` later
   * than `reviewedAt` is how the admin list knows it was edited since review;
   * both are the database's clock, so an app server's drift can't flip it.
   * Null when they have no editable business by that code.
   */
  async updateOwned(userId: string, listingCode: string, edit: ProviderEdit) {
    const [row] = await this.database
      .update(providers)
      .set({ ...edit, editedAt: sql`now()` })
      .where(
        and(
          eq(providers.listingCode, listingCode),
          eq(providers.postedByUserId, userId),
          inArray(providers.status, [...EDITABLE]),
        ),
      )
      .returning(SELECT_OWN)
      .catch((error: unknown) => refuseUnknownPincode(error, edit.pincode));
    return row ?? null;
  }

  /**
   * Moves one of the owner's businesses, in one conditional UPDATE so two
   * moves can't both win. `editedAt` is left alone: a pause is not an edit.
   */
  async moveOwned(userId: string, listingCode: string, move: OwnerMove) {
    const { from, to } = OWNER_MOVES[move];
    const [row] = await this.database
      .update(providers)
      .set({ status: to })
      .where(
        and(
          eq(providers.listingCode, listingCode),
          eq(providers.postedByUserId, userId),
          inArray(providers.status, [...from]),
        ),
      )
      .returning(SELECT_OWN);
    return row ?? this.cannotMove(userId, listingCode);
  }

  /**
   * Takes one of the owner's businesses down for good. Its offered quotes are
   * withdrawn and unfinished jobs cancelled in the same transaction, each
   * customer told once; their requests stay open for other businesses.
   * Locked first, as account deletion does, so a booking or quote acceptance
   * in flight lands before the sweep or then finds the business archived.
   *
   * Not while our team has it paused or under review: unlisted, it could be
   * listed again in the same trade and go live without that review.
   */
  async unlistOwned(userId: string, listingCode: string, notifier: ErasureNotifier) {
    const row = await this.database.transaction(async (tx) => {
      const [owned] = await tx
        .select({ id: providers.id })
        .from(providers)
        .where(
          and(
            eq(providers.listingCode, listingCode),
            eq(providers.postedByUserId, userId),
            notInArray(providers.status, ['archived', 'paused', 'pending_review']),
          ),
        )
        .for('update');
      if (!owned) return null;

      const customers = await closeProviderWork(tx, [owned.id]);
      const [archived] = await tx
        .update(providers)
        .set({ status: 'archived' })
        .where(eq(providers.id, owned.id))
        .returning(SELECT_OWN);
      for (const customer of customers) {
        if (customer === userId) continue;
        await notifier.record(tx, {
          userId: customer,
          kind: 'service_update',
          title: 'A business closed its listing',
          body: 'Its quotes were withdrawn and its bookings cancelled. Your request stays open for other businesses.',
          link: '/services/workspace',
          dedupeKey: `provider-unlisted:${owned.id}:${customer}`,
        });
      }
      return archived ?? null;
    });
    // Outside the transaction: the check reads on its own connection.
    return row ?? this.cannotMove(userId, listingCode);
  }

  /** Why a move found no row: not theirs gives 404, otherwise it's in the wrong state. */
  private async cannotMove(userId: string, listingCode: string): Promise<never> {
    if (!(await this.findOwnedByCode(userId, listingCode)))
      throw new NotFoundError('PROVIDER_NOT_FOUND', 'No such provider');
    throw new ConflictError(
      'PROVIDER_STATE_CONFLICT',
      'This business can’t do that from where it stands now.',
    );
  }

  /** Everything this user has listed, whatever its status. */
  async listForUser(userId: string, limit = 50) {
    return this.database
      .select(SELECT_OWN)
      .from(providers)
      .where(eq(providers.postedByUserId, userId))
      .orderBy(desc(providers.createdAt))
      .limit(limit);
  }

  /** One business per person per trade — the guard against listing spam. An unlisted one doesn't count. */
  async findByOwnerAndCategory(userId: string, category: string) {
    const [row] = await this.database
      .select({ listingCode: providers.listingCode })
      .from(providers)
      .where(
        and(
          eq(providers.postedByUserId, userId),
          eq(providers.category, category),
          ne(providers.status, 'archived'),
        ),
      )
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

  /** The codes of these people's live businesses, newest first: one query however many people. */
  async listLiveCodesOf(userIds: string[], limit: number): Promise<string[]> {
    if (userIds.length === 0) return [];
    const rows = await this.database
      .select({ code: providers.listingCode })
      .from(providers)
      .where(and(inArray(providers.postedByUserId, userIds), eq(providers.status, 'published')))
      .orderBy(desc(providers.publishedAt), asc(providers.id))
      .limit(limit);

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
          inCity(providers.city, providers.pincode, city),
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

  /**
   * Records "I'm interested". Showing interest again refreshes the service and
   * the time. `tellOwner` runs in the same transaction, unless the owner's
   * account is closed. Both accounts are locked first, as account deletion does.
   */
  async recordInterest(
    input: {
      providerId: string;
      ownerUserId: string;
      userId: string;
      service: string;
      area: string | null;
    },
    tellOwner?: (tx: Executor) => Promise<unknown>,
  ) {
    const { ownerUserId, ...interest } = input;
    await this.database.transaction(async (tx) => {
      const active = await lockActiveAccounts(tx, [interest.userId, ownerUserId]);
      if (!active.has(interest.userId))
        throw new UnauthorizedError('ACCOUNT_DISABLED', 'This account is disabled');
      await tx
        .insert(providerInterests)
        .values({ ...interest, createdAt: new Date() })
        .onConflictDoUpdate({
          target: [providerInterests.providerId, providerInterests.userId],
          set: { service: interest.service, area: interest.area, createdAt: new Date() },
        });
      if (active.has(ownerUserId)) await tellOwner?.(tx);
    });
  }

  /** The id, owner and name a published provider needs to accept interest. */
  async findInterestTarget(listingCode: string) {
    const [row] = await this.database
      .select({
        id: providers.id,
        ownerUserId: providers.postedByUserId,
        businessName: providers.businessName,
      })
      .from(providers)
      .where(and(eq(providers.listingCode, listingCode), eq(providers.status, 'published')))
      .limit(1);

    return row ?? null;
  }

  /** One of this user's own businesses, whatever its status. */
  async findOwnedByCode(userId: string, listingCode: string) {
    const [row] = await this.database
      .select({ id: providers.id, category: providers.category })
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
