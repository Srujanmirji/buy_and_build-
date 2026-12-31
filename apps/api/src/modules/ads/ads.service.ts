import type {
  AdInput,
  AdminAd,
  AdPatch,
  AdStatus,
  PlacementAdResponse,
} from '@buybuild/contracts/types';

import { BadRequestError, NotFoundError } from '../../platform/http/app-error.js';
import type { StorageService } from '../../platform/storage/storage.service.js';
import { makePhotoSizes } from '../../platform/storage/photo-sizes.js';
import { pictureType, stripImageMetadata } from '../../platform/storage/strip-metadata.js';
import type { AuditRepository } from '../admin/audit.repository.js';
import type { AdChanges, AdsRepository } from './ads.repository.js';
import { AD_PLACEMENTS, type AdPlacement, type AdRow } from './ads.schema.js';

type Repository = Pick<
  AdsRepository,
  | 'countClick'
  | 'countImpression'
  | 'create'
  | 'findById'
  | 'findLive'
  | 'list'
  | 'remove'
  | 'update'
>;
type Storage = Pick<StorageService, 'read' | 'remove' | 'save'>;
type Audit = Pick<AuditRepository, 'record'>;

/** The width an ad image is stored at: the widest slot at twice its pixels, about 200KB as WebP. */
const STORED_WIDTH = 1600;

export function isAdPlacement(value: unknown): value is AdPlacement {
  return typeof value === 'string' && (AD_PLACEMENTS as readonly string[]).includes(value);
}

/**
 * The one check between an admin's form and the click redirect.
 *
 * https only, so `javascript:`, `data:` and plain http are refused; no
 * `user:password@` part, which is how a link disguises its real host. Returns
 * the URL as the browser will read it, so what is stored is what is followed.
 */
export function safeTargetUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new BadRequestError('INVALID_TARGET_URL', 'The link must be a full https:// address.');
  }
  if (url.protocol !== 'https:' || url.hostname === '') {
    throw new BadRequestError('INVALID_TARGET_URL', 'The link must start with https://.');
  }
  if (url.username !== '' || url.password !== '') {
    throw new BadRequestError(
      'INVALID_TARGET_URL',
      'The link must not contain a user name or password.',
    );
  }
  return url.toString();
}

function cleanCity(city: string | null | undefined): string | null {
  const trimmed = city?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

function dateWindow(
  startsAt: string | Date,
  endsAt: string | Date,
): { startsAt: Date; endsAt: Date } {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new BadRequestError('INVALID_DATES', 'Start and end must be dates.');
  }
  if (end <= start) throw new BadRequestError('INVALID_DATES', 'The end must be after the start.');
  return { startsAt: start, endsAt: end };
}

export function adStatus(
  row: Pick<AdRow, 'imageKey' | 'isActive' | 'startsAt' | 'endsAt'>,
  now: Date,
): AdStatus {
  if (row.imageKey === null) return 'needs_image';
  if (!row.isActive) return 'paused';
  if (now < row.startsAt) return 'scheduled';
  if (now >= row.endsAt) return 'ended';
  return 'live';
}

/** Changes with the image, so a replaced picture is never served from a stale cache. */
function imageUrl(row: AdRow): string | null {
  if (row.imageKey === null) return null;
  const version = row.imageKey.slice(row.imageKey.indexOf('/') + 1, row.imageKey.indexOf('-'));
  return `/v1/ads/${row.id}/image?v=${version}`;
}

function toAdmin(row: AdRow, now: Date): AdminAd {
  return {
    id: row.id,
    placement: row.placement,
    advertiserName: row.advertiserName,
    headline: row.headline,
    ctaLabel: row.ctaLabel,
    targetUrl: row.targetUrl,
    city: row.city,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    isActive: row.isActive,
    imageUrl: imageUrl(row),
    status: adStatus(row, now),
    impressions: row.impressions,
    clicks: row.clicks,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class AdsService {
  constructor(
    private readonly repository: Repository,
    private readonly storage: Storage,
    private readonly audit: Audit,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // --- public ---------------------------------------------------------------

  async placementAd(placement: AdPlacement, city: string | null): Promise<PlacementAdResponse> {
    const row = await this.repository.findLive(placement, cleanCity(city), this.now());
    if (row === null) return { ad: null };
    return {
      ad: {
        id: row.id,
        placement: row.placement,
        advertiserName: row.advertiserName,
        headline: row.headline,
        ctaLabel: row.ctaLabel,
        imageUrl: imageUrl(row) as string,
        clickUrl: `/v1/ads/${row.id}/click`,
      },
    };
  }

  async recordImpression(id: string): Promise<void> {
    await this.repository.countImpression(id);
  }

  /** Where a click goes: the stored address, checked again on the way out. */
  async follow(id: string): Promise<string> {
    const target = await this.repository.countClick(id);
    if (target === null) throw new NotFoundError('AD_NOT_FOUND', 'That ad is not here.');
    return safeTargetUrl(target);
  }

  async image(id: string) {
    const row = await this.repository.findById(id);
    if (row?.imageKey == null) throw new NotFoundError('AD_NOT_FOUND', 'That ad is not here.');
    return this.storage.read(row.imageKey);
  }

  // --- staff ----------------------------------------------------------------

  async list(): Promise<AdminAd[]> {
    const now = this.now();
    return (await this.repository.list()).map((row) => toAdmin(row, now));
  }

  async create(input: AdInput, adminId: string): Promise<AdminAd> {
    const row = await this.repository.create({
      placement: input.placement,
      advertiserName: input.advertiserName.trim(),
      headline: input.headline.trim(),
      ctaLabel: input.ctaLabel.trim(),
      targetUrl: safeTargetUrl(input.targetUrl),
      city: cleanCity(input.city),
      ...dateWindow(input.startsAt, input.endsAt),
      createdBy: adminId,
    });
    await this.audit.record({
      action: 'ad.created',
      actorUserId: adminId,
      subjectType: 'ad',
      subjectId: row.id,
      detail: { placement: row.placement, advertiser: row.advertiserName },
    });
    return toAdmin(row, this.now());
  }

  async update(id: string, patch: AdPatch, adminId: string): Promise<AdminAd> {
    const current = await this.existing(id);
    const dates =
      patch.startsAt !== undefined || patch.endsAt !== undefined
        ? dateWindow(patch.startsAt ?? current.startsAt, patch.endsAt ?? current.endsAt)
        : {};
    const changes: AdChanges = {
      ...dates,
      ...(patch.placement !== undefined && { placement: patch.placement }),
      ...(patch.advertiserName !== undefined && { advertiserName: patch.advertiserName.trim() }),
      ...(patch.headline !== undefined && { headline: patch.headline.trim() }),
      ...(patch.ctaLabel !== undefined && { ctaLabel: patch.ctaLabel.trim() }),
      ...(patch.targetUrl !== undefined && { targetUrl: safeTargetUrl(patch.targetUrl) }),
      ...(patch.city !== undefined && { city: cleanCity(patch.city) }),
      ...(patch.isActive !== undefined && { isActive: patch.isActive }),
    };

    const row = await this.repository.update(id, changes);
    if (row === null) throw new NotFoundError('AD_NOT_FOUND', 'That ad is not here.');
    await this.audit.record({
      action:
        patch.isActive === false
          ? 'ad.paused'
          : patch.isActive === true
            ? 'ad.resumed'
            : 'ad.edited',
      actorUserId: adminId,
      subjectType: 'ad',
      subjectId: id,
      detail: { fields: Object.keys(changes) },
    });
    return toAdmin(row, this.now());
  }

  async remove(id: string, adminId: string): Promise<void> {
    const row = await this.repository.remove(id);
    if (row === null) throw new NotFoundError('AD_NOT_FOUND', 'That ad is not here.');
    if (row.imageKey !== null) await this.storage.remove(row.imageKey);
    await this.audit.record({
      action: 'ad.deleted',
      actorUserId: adminId,
      subjectType: 'ad',
      subjectId: id,
      detail: { advertiser: row.advertiserName, impressions: row.impressions, clicks: row.clicks },
    });
  }

  /**
   * Re-encoded as one WebP before storing: refuses a file that is not a
   * picture, drops its metadata, and keeps a phone photo from going out at 4MB
   * on every page view. Checked first as listing photos are, so every photo
   * has the same limits.
   */
  async setImage(
    id: string,
    bytes: Buffer,
    contentType: string,
    adminId: string,
  ): Promise<AdminAd> {
    const current = await this.existing(id);
    if (bytes.length === 0) throw new BadRequestError('FILE_EMPTY', 'That file is empty.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
      throw new BadRequestError('FILE_TYPE_NOT_ALLOWED', 'The image must be a JPEG, PNG or WebP.');
    }
    const clean = stripImageMetadata(bytes, pictureType(bytes, contentType));
    const sized = (await makePhotoSizes(clean)).find((size) => size.width === STORED_WIDTH);
    const stored = await this.storage.save('ads', (sized ?? { bytes: clean }).bytes, 'image/webp');

    const row = await this.repository.update(id, { imageKey: stored.key });
    if (row === null) {
      await this.storage.remove(stored.key);
      throw new NotFoundError('AD_NOT_FOUND', 'That ad is not here.');
    }
    if (current.imageKey !== null) await this.storage.remove(current.imageKey);
    await this.audit.record({
      action: 'ad.image_set',
      actorUserId: adminId,
      subjectType: 'ad',
      subjectId: id,
    });
    return toAdmin(row, this.now());
  }

  private async existing(id: string): Promise<AdRow> {
    const row = await this.repository.findById(id);
    if (row === null) throw new NotFoundError('AD_NOT_FOUND', 'That ad is not here.');
    return row;
  }
}
