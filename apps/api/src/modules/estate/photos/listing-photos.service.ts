import type { StaffRole } from '@buybuild/contracts/types';
import { hasAnyStaffRole } from '../../identity/staff-roles.js';
import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';

import type { ListingPhoto, OwnListingPhoto, UpdateListingPhotoRequest } from '@buybuild/contracts/types';

import { BadRequestError, ConflictError, NotFoundError } from '../../../platform/http/app-error.js';
import { makePhotoSizes, type PhotoWidth } from '../../../platform/storage/photo-sizes.js';
import type { StorageService } from '../../../platform/storage/storage.service.js';
import { stripImageMetadata } from '../../../platform/storage/strip-metadata.js';
import type { EstateRepository, ImageKind, PhotoTag } from '../listings/listings.repository.js';
import { STORAGE_QUOTA_PROBLEM } from '../listings/media-quota.js';

type Repository = Pick<
  EstateRepository,
  | 'addPhoto'
  | 'findListingOwner'
  | 'findPhoto'
  | 'findPhotoFile'
  | 'listOwnPhotos'
  | 'removePhoto'
  | 'setCoverPhoto'
  | 'setPhotoTag'
>;

type Storage = Pick<
  StorageService,
  'read' | 'readSized' | 'remove' | 'save' | 'saveSized'
>;

/** Enough for every room and the outside; beyond it, nobody scrolls. */
export const MAX_PHOTOS = 30;

/** A floor plan per floor, and then some. */
export const MAX_FLOOR_PLANS = 10;

/** Taken down or archived listings are finished with; nothing more goes on them. */
const LOCKED_STATUSES = new Set(['rejected', 'archived']);

function tooMany(kind: ImageKind): ConflictError {
  return new ConflictError(
    'TOO_MANY_PHOTOS',
    kind === 'photo'
      ? `A listing can have ${MAX_PHOTOS} photos. Remove one to add another.`
      : `A listing can have ${MAX_FLOOR_PLANS} floor plans. Remove one to add another.`,
  );
}

/** Photos are served from this API; the website reaches it on the same origin. */
function photoUrl(id: string): string {
  return `/v1/listings/photos/${id}`;
}

interface Viewer {
  id: string;
  staffRoles: readonly StaffRole[];
}

/**
 * Photos on property listings.
 *
 * Only the account that posted a listing can change its photos. Listings go
 * live as soon as they are posted (see EstateRepository.create), so a photo
 * added to a live listing is public at once. Adding one puts an already
 * reviewed listing back in the moderation queue (EstateRepository.addPhoto).
 */
export class ListingPhotosService {
  constructor(
    private readonly repository: Repository,
    private readonly storage: Storage,
    /** Drops the listing's cached public page, so a change shows at once. */
    private readonly forgetPublic?: (listingCode: string) => Promise<void>,
  ) {}

  /** Photos then floor plans, with any an admin removed and why. */
  async list(listingId: string, userId: string): Promise<OwnListingPhoto[]> {
    await this.ownListing(listingId, userId);
    return this.repository.listOwnPhotos(listingId);
  }

  async add(
    listingId: string,
    userId: string,
    bytes: Buffer,
    contentType: string,
    { kind, tag }: { kind: ImageKind; tag: PhotoTag | null } = { kind: 'photo', tag: null },
  ): Promise<ListingPhoto> {
    if (kind === 'floor_plan' && tag !== null) {
      throw new BadRequestError('TAG_NOT_ALLOWED', 'A floor plan takes no tag.');
    }
    const listing = await this.ownListing(listingId, userId);
    const max = kind === 'photo' ? MAX_PHOTOS : MAX_FLOOR_PLANS;

    if (LOCKED_STATUSES.has(listing.status)) {
      throw new ConflictError('LISTING_LOCKED', 'This listing was taken down and can no longer be edited.');
    }

    // Before anything is decoded or stored: a full listing costs nothing more.
    // addPhoto checks again under a lock, for uploads that arrive together.
    const live = (await this.repository.listOwnPhotos(listingId)).filter(
      (image) => image.kind === kind && image.removedReason === null,
    );
    if (live.length >= max) throw tooMany(kind);

    const type = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
    // Before storage: the stripped bytes are the only ones ever written.
    const clean = stripImageMetadata(bytes, type);
    // Also before storage: a photo too large or broken to resize is refused, not kept.
    const sizes = await makePhotoSizes(clean);
    const stored = await this.storage.save('listings', clean, type);
    const id = randomUUID();

    try {
      await Promise.all(sizes.map((size) => this.storage.saveSized(stored.key, size.width, size.bytes)));
      const result = await this.repository.addPhoto(
        {
          id,
          listingId,
          kind,
          tag,
          url: photoUrl(id),
          storageKey: stored.key,
          contentType: stored.contentType,
          sizeBytes: stored.sizeBytes,
        },
        max,
        userId,
      );

      if (!result.added && result.reason === 'quota') {
        throw new ConflictError('STORAGE_QUOTA_EXCEEDED', STORAGE_QUOTA_PROBLEM);
      }
      if (!result.added) throw tooMany(kind);

      await this.forgetPublic?.(listing.listingCode);
      return { id, url: photoUrl(id), isCover: result.isCover, kind, tag };
    } catch (error) {
      // A row that never got written — full listing or failed insert — must
      // not leave its file behind.
      await this.storage.remove(stored.key);
      throw error;
    }
  }

  /**
   * Makes a photo the cover and/or changes its tag. A photo an admin removed
   * is 409: it can only be deleted, so the owner cannot quietly revive it.
   */
  async update(
    listingId: string,
    photoId: string,
    userId: string,
    change: UpdateListingPhotoRequest,
  ): Promise<OwnListingPhoto[]> {
    const listing = await this.ownListing(listingId, userId);

    const photo = await this.repository.findPhoto(listingId, photoId);
    if (photo === null) throw new NotFoundError('PHOTO_NOT_FOUND', 'No such photo on this listing.');
    if (photo.removedAt !== null) {
      throw new ConflictError('PHOTO_REMOVED', 'This photo was removed by our team. Delete it, or add another.');
    }
    if (photo.kind === 'floor_plan' && change.isCover) {
      throw new BadRequestError('FLOOR_PLAN_NOT_COVER', 'A floor plan cannot be the cover photo.');
    }
    if (photo.kind === 'floor_plan' && change.tag) {
      throw new BadRequestError('TAG_NOT_ALLOWED', 'A floor plan takes no tag.');
    }

    // False only if an admin removed it since the check above.
    if (change.tag !== undefined && !(await this.repository.setPhotoTag(listingId, photoId, change.tag))) {
      throw new ConflictError('PHOTO_REMOVED', 'This photo was removed by our team. Delete it, or add another.');
    }
    if (change.isCover && !(await this.repository.setCoverPhoto(listingId, photoId))) {
      throw new NotFoundError('PHOTO_NOT_FOUND', 'No such photo on this listing.');
    }
    await this.forgetPublic?.(listing.listingCode);
    return this.repository.listOwnPhotos(listingId);
  }

  async remove(listingId: string, photoId: string, userId: string): Promise<void> {
    const listing = await this.ownListing(listingId, userId);

    const removed = await this.repository.removePhoto(listingId, photoId);
    if (!removed) throw new NotFoundError('PHOTO_NOT_FOUND', 'No such photo on this listing.');

    if (removed.storageKey !== null) {
      await this.storage.remove(removed.storageKey);
    }
    await this.forgetPublic?.(listing.listingCode);
  }

  /**
   * The bytes, if this viewer may see them.
   *
   * Public while the listing is published; otherwise only its poster or an
   * admin. Every refusal is the same 404, so a hidden listing's photos do not
   * confirm it exists.
   *
   * With a width, the smaller WebP copy; the original when there is none yet.
   * `isSized` says which came back, because only a copy is final for its URL.
   */
  async file(
    photoId: string,
    viewer: Viewer | null,
    width?: PhotoWidth,
  ): Promise<{ contentType: string; sizeBytes: number; stream: Readable; isSized: boolean }> {
    const photo = await this.repository.findPhotoFile(photoId);

    const isPublic =
      photo !== null &&
      photo.removedAt === null &&
      // A sold or rented listing keeps its public page, and the page its photos.
      (photo.listingStatus === 'published' || photo.listingStatus === 'unavailable');
    // A photo an admin removed is only for its poster and admins, like an unpublished listing's.
    const visible =
      photo !== null &&
      photo.storageKey !== null &&
      (isPublic || (viewer !== null && hasAnyStaffRole(viewer.staffRoles, ['moderator'])) || viewer?.id === photo.postedByUserId);

    if (!visible || photo.storageKey === null) {
      throw new NotFoundError('PHOTO_NOT_FOUND', 'No such photo.');
    }
    if (width !== undefined) {
      const sized = await this.storage.readSized(photo.storageKey, width);
      if (sized !== null) return { ...sized, isSized: true };
    }
    return { ...(await this.storage.read(photo.storageKey)), isSized: false };
  }

  /** Someone else's listing is "not found", never "forbidden". */
  private async ownListing(listingId: string, userId: string) {
    const listing = await this.repository.findListingOwner(listingId);
    if (listing === null || listing.postedByUserId !== userId) {
      throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing.');
    }
    return listing;
  }
}
