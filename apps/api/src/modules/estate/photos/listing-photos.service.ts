import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';

import type { ListingPhoto } from '@buybuild/contracts/types';

import { AppError, ConflictError, NotFoundError } from '../../../platform/http/app-error.js';
import { makePhotoSizes, type PhotoWidth } from '../../../platform/storage/photo-sizes.js';
import type { StorageService } from '../../../platform/storage/storage.service.js';
import { stripImageMetadata } from '../../../platform/storage/strip-metadata.js';
import type { EstateRepository } from '../listings/listings.repository.js';

type Repository = Pick<
  EstateRepository,
  | 'addPhoto'
  | 'findListingOwner'
  | 'findPhotoFile'
  | 'listPhotos'
  | 'removePhoto'
  | 'setCoverPhoto'
>;

type Storage = Pick<
  StorageService,
  'read' | 'readSized' | 'remove' | 'removeSized' | 'save' | 'saveSized'
>;

/** Enough for every room and the outside; beyond it, nobody scrolls. */
export const MAX_PHOTOS = 20;

/** Taken down or archived listings are finished with; nothing more goes on them. */
const LOCKED_STATUSES = new Set(['rejected', 'archived']);

/** Photos are served from this API; the website reaches it on the same origin. */
function photoUrl(id: string): string {
  return `/v1/listings/photos/${id}`;
}

interface Viewer {
  id: string;
  role: string;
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
  ) {}

  async list(listingId: string, userId: string): Promise<ListingPhoto[]> {
    await this.ownListing(listingId, userId);
    return this.repository.listPhotos(listingId);
  }

  async add(
    listingId: string,
    userId: string,
    bytes: Buffer,
    contentType: string,
  ): Promise<ListingPhoto> {
    const listing = await this.ownListing(listingId, userId);

    if (LOCKED_STATUSES.has(listing.status)) {
      throw new ConflictError('LISTING_LOCKED', 'This listing was taken down and can no longer be edited.');
    }

    const type = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
    // Before storage: the stripped bytes are the only ones ever written.
    const clean = stripImageMetadata(bytes, type);
    const stored = await this.storage.save('listings', clean, type);
    const id = randomUUID();

    try {
      await this.saveSizes(stored.key, clean);
      const result = await this.repository.addPhoto(
        {
          id,
          listingId,
          url: photoUrl(id),
          storageKey: stored.key,
          contentType: stored.contentType,
          sizeBytes: stored.sizeBytes,
        },
        MAX_PHOTOS,
      );

      if (!result.added) {
        throw new ConflictError(
          'TOO_MANY_PHOTOS',
          `A listing can have ${MAX_PHOTOS} photos. Remove one to add another.`,
        );
      }

      return { id, url: photoUrl(id), isCover: result.isCover };
    } catch (error) {
      // A row that never got written — full listing or failed insert — must
      // not leave its file behind.
      await this.storage.remove(stored.key);
      await this.storage.removeSized(stored.key);
      throw error;
    }
  }

  async makeCover(listingId: string, photoId: string, userId: string): Promise<ListingPhoto[]> {
    await this.ownListing(listingId, userId);

    if (!(await this.repository.setCoverPhoto(listingId, photoId))) {
      throw new NotFoundError('PHOTO_NOT_FOUND', 'No such photo on this listing.');
    }
    return this.repository.listPhotos(listingId);
  }

  async remove(listingId: string, photoId: string, userId: string): Promise<void> {
    await this.ownListing(listingId, userId);

    const removed = await this.repository.removePhoto(listingId, photoId);
    if (!removed) throw new NotFoundError('PHOTO_NOT_FOUND', 'No such photo on this listing.');

    if (removed.storageKey !== null) {
      await this.storage.remove(removed.storageKey);
      await this.storage.removeSized(removed.storageKey);
    }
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

    const visible =
      photo !== null &&
      photo.storageKey !== null &&
      // A sold or rented listing keeps its public page, and the page its photos.
      (photo.listingStatus === 'published' ||
        photo.listingStatus === 'unavailable' ||
        viewer?.role === 'admin' ||
        viewer?.id === photo.postedByUserId);

    if (!visible || photo.storageKey === null) {
      throw new NotFoundError('PHOTO_NOT_FOUND', 'No such photo.');
    }
    if (width !== undefined) {
      const sized = await this.storage.readSized(photo.storageKey, width);
      if (sized !== null) return { ...sized, isSized: true };
    }
    return { ...(await this.storage.read(photo.storageKey)), isSized: false };
  }

  /**
   * The smaller copies a page shows instead of the original.
   *
   * A photo the image library cannot decode is still kept, as it always was:
   * the stripper has already checked its structure, and without copies it is
   * simply served whole.
   */
  private async saveSizes(key: string, clean: Buffer): Promise<void> {
    let sizes: Awaited<ReturnType<typeof makePhotoSizes>>;
    try {
      sizes = await makePhotoSizes(clean);
    } catch (error) {
      if (error instanceof AppError && error.code === 'PHOTO_UNREADABLE') return;
      throw error;
    }
    await Promise.all(sizes.map((size) => this.storage.saveSized(key, size.width, size.bytes)));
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
