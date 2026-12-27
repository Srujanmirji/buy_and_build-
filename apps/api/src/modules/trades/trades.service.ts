import type {
  ListProviderRequest,
  MyInterest,
  OwnProvider,
  ProviderInterestSummary,
  ProviderSearchResult,
  PublicProvider,
  ShowInterestRequest,
  ShowInterestResult,
  UpdateProviderRequest,
} from '@buybuild/contracts/types';
import { CONTACT_DETAILS_MESSAGE, hasContactDetails, scrubContactDetails } from '@buybuild/contracts/contact-details';

import { BadRequestError, ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import { interestShown } from '../notifications/lead-messages.js';
import type { ErasureNotifier } from './account-erasure.js';
import type { OwnerMove, ProviderSearch, TradesRepository } from './trades.repository.js';
import { assertCleanText } from '../../platform/content/word-filter.js';

type Repository = Pick<
  TradesRepository,
  | 'create'
  | 'findByOwnerAndCategory'
  | 'findContactSubject'
  | 'findPublishedByCode'
  | 'listCodesPostedBy'
  | 'listLiveCodesOf'
  | 'listCategoriesInUse'
  | 'listForUser'
  | 'searchPublished'
  | 'recordInterest'
  | 'findInterestTarget'
  | 'findOwnedByCode'
  | 'countRecentInterest'
  | 'listInterestSince'
  | 'listInterestsForUser'
  | 'countByCategory'
  | 'assertActiveCategories'
  | 'updateOwned'
  | 'moveOwned'
  | 'unlistOwned'
>;

/** A number in the name or the about line would reach every visitor and skip contact access. */
function assertNoContactDetails(fields: (string | undefined)[]): void {
  if (fields.some((field) => field !== undefined && hasContactDetails(field)))
    throw new BadRequestError('CONTACT_DETAILS_IN_LISTING', CONTACT_DETAILS_MESSAGE);
}

/** An interest's area, unless it finishes a number the service starts ("call 98450", "12345"). */
function ownerArea(service: string, area: string): string | null {
  const isSplit =
    hasContactDetails(`${service}, ${area}`) && !hasContactDetails(service) && !hasContactDetails(area);
  return isSplit ? null : scrubContactDetails(area);
}

/** The words every visitor reads on a business. */
function assertPublicText({ businessName, about, city, locality }: UpdateProviderRequest): void {
  assertCleanText({ businessName, about, city, locality });
}

/** Each other service once, and never the main trade again. */
function otherServices(slugs: string[], category: string): string[] {
  return [...new Set(slugs)].filter((slug) => slug !== category);
}

type OwnRow = NonNullable<Awaited<ReturnType<TradesRepository['updateOwned']>>>;

function toOwnProvider(row: OwnRow): OwnProvider {
  return { ...toPublicProvider(row), status: row.status, reviewerFeedback: row.reviewerFeedback };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The most common value and how often it appears, or null for an empty list. */
function tally(values: (string | null)[]) {
  const counts = new Map<string, number>();
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, count]) => ({ name, count }));
}

type ProviderRow = NonNullable<Awaited<ReturnType<TradesRepository['findPublishedByCode']>>>;

export function toPublicProvider(row: ProviderRow): PublicProvider {
  return {
    id: row.id,
    listingCode: row.listingCode,
    businessName: row.businessName,
    category: row.category,
    ...(row.alsoCategories?.length ? { alsoCategories: row.alsoCategories } : {}),
    about: row.about,
    locality: row.locality,
    city: row.city,
    pincode: row.pincode,
    experienceYears: row.experienceYears,
    projectsCompleted: row.projectsCompleted,
    ratingCount: row.ratingCount,
    /**
     * Null until somebody has actually rated them.
     *
     * Sending 0 would render as zero stars, which reads as "rated badly" rather
     * than "not rated yet" — an unfair thing to do to a new business.
     */
    averageRating:
      row.ratingCount > 0 ? Math.round((row.ratingSum / row.ratingCount) * 10) / 10 : null,
    isVerified: row.isVerified,
    publishedAt: row.publishedAt === null ? null : row.publishedAt.toISOString(),
  };
}

export class TradesService {
  /** `notifier` tells customers when a business they use is unlisted, and owners of new interest. */
  constructor(
    private readonly repository: Repository,
    private readonly notifier?: ErasureNotifier,
    /** Drops the cached public read, so an owner's change shows at once. */
    private readonly forgetPublic?: (listingCode: string) => Promise<void>,
  ) {}

  async search(filters: ProviderSearch, now = new Date()): Promise<ProviderSearchResult> {
    const { rows, total } = await this.repository.searchPublished(filters);
    const interest = await this.repository.countRecentInterest(
      rows.map((row) => row.id),
      new Date(now.getTime() - 30 * DAY_MS),
    );
    return {
      items: rows.map((row) => ({
        ...toPublicProvider(row),
        interestCount: interest.get(row.id) ?? 0,
      })),
      total,
    };
  }

  /**
   * A customer says "I'm interested". Their name and number are not sent to the
   * business; the business sees that someone is interested, in what, and where.
   */
  async showInterest(
    listingCode: string,
    input: ShowInterestRequest,
    userId: string,
    now = new Date(),
  ): Promise<ShowInterestResult> {
    assertCleanText({ service: input.service, area: input.area });
    const target = await this.repository.findInterestTarget(listingCode);
    if (!target) throw new NotFoundError('PROVIDER_NOT_FOUND', 'No such provider');
    if (target.ownerUserId === userId)
      throw new BadRequestError('OWN_LISTING', 'You cannot show interest in your own business.');

    const { notifier } = this;
    await this.repository.recordInterest(
      {
        providerId: target.id,
        ownerUserId: target.ownerUserId,
        userId,
        service: input.service.trim(),
        area: input.area?.trim() || null,
      },
      notifier
        ? (tx) =>
            notifier.record(
              tx,
              interestShown({
                ownerUserId: target.ownerUserId,
                customerUserId: userId,
                providerId: target.id,
                businessName: target.businessName,
              }),
            )
        : undefined,
    );
    const counts = await this.repository.countRecentInterest(
      [target.id],
      new Date(now.getTime() - 30 * DAY_MS),
    );
    return { interestCount: counts.get(target.id) ?? 0 };
  }

  /** The owner's view of interest in one of their businesses. Counts only, never people. */
  async interestSummary(
    userId: string,
    listingCode: string,
    now = new Date(),
  ): Promise<ProviderInterestSummary> {
    const owned = await this.repository.findOwnedByCode(userId, listingCode);
    if (!owned) throw new NotFoundError('PROVIDER_NOT_FOUND', 'No such provider');

    const ago = (days: number) => now.getTime() - days * DAY_MS;
    // The customer's own words: a number typed into them is not the business's to have.
    const rows = (await this.repository.listInterestSince(owned.id, new Date(ago(60)))).map((row) => ({
      ...row,
      service: scrubContactDetails(row.service),
      area: row.area && ownerArea(row.service, row.area),
    }));
    const month = rows.filter((row) => row.createdAt.getTime() >= ago(30));
    const services = tally(month.map((row) => row.service));
    const areas = tally(month.map((row) => row.area));

    return {
      thisMonth: month.length,
      lastMonth: rows.length - month.length,
      thisWeek: month.filter((row) => row.createdAt.getTime() >= ago(7)).length,
      today: month.filter((row) => row.createdAt.getTime() >= ago(1)).length,
      topService: services[0] ?? null,
      topArea: areas[0] ?? null,
      areas: areas.slice(0, 5),
      recent: month.slice(0, 20).map((row) => ({
        service: row.service,
        area: row.area,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  /** How many published providers each category has in a city. */
  async categoryCounts(city: string) {
    return this.repository.countByCategory(city);
  }

  async listMyInterests(userId: string): Promise<MyInterest[]> {
    return (await this.repository.listInterestsForUser(userId)).map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  /**
   * Lists a business for the signed-in user.
   *
   * The owner comes from the session, never the body. Rating, verification and
   * the listing code are absent from the request by design: a business that
   * could set its own rating would, and one that could set isVerified would be
   * claiming a check nobody performed.
   */
  async list(input: ListProviderRequest, userId: string): Promise<PublicProvider> {
    assertNoContactDetails([input.businessName, input.about, input.city, input.locality]);
    assertPublicText(input);
    // Optional in the request for older rows' sake; a new business without one
    // is missing from its own district's directory.
    if (!input.pincode)
      throw new BadRequestError('PINCODE_REQUIRED', 'Enter the six-digit pincode you work from.');
    const existing = await this.repository.findByOwnerAndCategory(userId, input.category);
    if (existing) {
      throw new ConflictError(
        'PROVIDER_ALREADY_LISTED',
        `You already list a business in this trade (${existing.listingCode})`,
      );
    }

    // Built field by field rather than spread. The route's schema already
    // rejects unknown keys, but this method is reachable from anywhere in the
    // process and the fields being excluded are the ones worth lying about:
    // isVerified, the rating, and the listing code.
    return toPublicProvider(
      await this.repository.create({
        postedByUserId: userId,
        businessName: input.businessName.trim(),
        category: input.category,
        alsoCategories: otherServices(input.alsoCategories ?? [], input.category),
        about: input.about?.trim(),
        locality: input.locality?.trim() ?? '',
        city: input.city.trim(),
        pincode: input.pincode,
        experienceYears: input.experienceYears,
        projectsCompleted: input.projectsCompleted,
      }),
    );
  }

  /** The owner's own businesses, with where each stands and why our team paused it, if it did. */
  async listMine(userId: string): Promise<OwnProvider[]> {
    return (await this.repository.listForUser(userId)).map(toOwnProvider);
  }

  /**
   * The owner edits a business. The trade can't change (C14), and the status
   * doesn't either: it stays live and our team reviews the edit afterwards (C13).
   * Fields outside the request, like isVerified, never reach the row: the
   * edit is built field by field, as in list().
   */
  async update(
    userId: string,
    listingCode: string,
    input: UpdateProviderRequest,
  ): Promise<OwnProvider> {
    const owned = await this.repository.findOwnedByCode(userId, listingCode);
    if (!owned) throw new NotFoundError('PROVIDER_NOT_FOUND', 'No such provider');
    assertNoContactDetails([input.businessName, input.about, input.city, input.locality]);
    assertPublicText(input);

    const alsoCategories =
      input.alsoCategories && otherServices(input.alsoCategories, owned.category);
    const edit = {
      businessName: input.businessName?.trim(),
      about: input.about?.trim(),
      locality: input.locality?.trim(),
      city: input.city?.trim(),
      pincode: input.pincode,
      experienceYears: input.experienceYears,
      projectsCompleted: input.projectsCompleted,
      alsoCategories,
    };
    if (Object.values(edit).every((value) => value === undefined))
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Change at least one detail of the business.',
      );
    if (alsoCategories) await this.repository.assertActiveCategories(alsoCategories);

    const row = await this.repository.updateOwned(userId, listingCode, edit);
    if (!row) throw new NotFoundError('PROVIDER_NOT_FOUND', 'No such provider');
    await this.forgetPublic?.(row.listingCode);
    return toOwnProvider(row);
  }

  /** Pause, resume, unlist, or send a business our team paused back for review. */
  async changeStatus(
    userId: string,
    listingCode: string,
    action: OwnerMove | 'unlist',
  ): Promise<OwnProvider> {
    let row;
    if (action !== 'unlist') row = await this.repository.moveOwned(userId, listingCode, action);
    else {
      if (!this.notifier) throw new Error('Unlisting needs a notifier to tell customers');
      row = await this.repository.unlistOwned(userId, listingCode, this.notifier);
    }
    await this.forgetPublic?.(row.listingCode);
    return toOwnProvider(row);
  }

  async findPublic(listingCode: string): Promise<PublicProvider> {
    const row = await this.repository.findPublishedByCode(listingCode);
    if (!row) throw new NotFoundError('PROVIDER_NOT_FOUND', 'No such provider');
    return toPublicProvider(row);
  }

  /** For contact reveals: a published provider's name and owner. Never the phone. */
  async findContactSubject(listingCode: string) {
    return this.repository.findContactSubject(listingCode);
  }

  /** For contact reveals: which providers' leads belong to this user. */
  async listCodesPostedBy(userId: string): Promise<string[]> {
    return this.repository.listCodesPostedBy(userId);
  }

  /** For blocks: what is live from the people someone blocked. */
  async listLiveCodesOf(userIds: string[], limit: number): Promise<string[]> {
    return this.repository.listLiveCodesOf(userIds, limit);
  }
}
