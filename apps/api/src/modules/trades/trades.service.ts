import type {
  ListProviderRequest,
  ProviderSearchResult,
  PublicProvider,
} from '@buybuild/contracts/types';

import { ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import type { ProviderSearch, TradesRepository } from './trades.repository.js';

type Repository = Pick<
  TradesRepository,
  | 'create'
  | 'findByOwnerAndCategory'
  | 'findContactSubject'
  | 'findPublishedByCode'
  | 'listCodesPostedBy'
  | 'listCategoriesInUse'
  | 'listForUser'
  | 'searchPublished'
>;

type ProviderRow = NonNullable<Awaited<ReturnType<TradesRepository['findPublishedByCode']>>>;

export function toPublicProvider(row: ProviderRow): PublicProvider {
  return {
    id: row.id,
    listingCode: row.listingCode,
    businessName: row.businessName,
    category: row.category,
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
  constructor(private readonly repository: Repository) {}

  async search(filters: ProviderSearch): Promise<ProviderSearchResult> {
    const { rows, total } = await this.repository.searchPublished(filters);
    return { items: rows.map(toPublicProvider), total };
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
        about: input.about?.trim(),
        locality: input.locality.trim(),
        city: input.city.trim(),
        pincode: input.pincode,
        experienceYears: input.experienceYears,
        projectsCompleted: input.projectsCompleted,
      }),
    );
  }

  async listMine(userId: string): Promise<PublicProvider[]> {
    return (await this.repository.listForUser(userId)).map(toPublicProvider);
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
}
