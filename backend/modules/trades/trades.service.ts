import type { ProviderSearchResult, PublicProvider } from '@buybuild/contracts/types';

import { NotFoundError } from '../../src/http/app-error.js';
import type { ProviderSearch, TradesRepository } from './trades.repository.js';

type Repository = Pick<
  TradesRepository,
  'findPublishedByCode' | 'listCategoriesInUse' | 'searchPublished'
>;

type ProviderRow = NonNullable<Awaited<ReturnType<TradesRepository['findPublishedByCode']>>>;

function toPublicProvider(row: ProviderRow): PublicProvider {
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

  async findPublic(listingCode: string): Promise<PublicProvider> {
    const row = await this.repository.findPublishedByCode(listingCode);
    if (!row) throw new NotFoundError('PROVIDER_NOT_FOUND', 'No such provider');
    return toPublicProvider(row);
  }
}
