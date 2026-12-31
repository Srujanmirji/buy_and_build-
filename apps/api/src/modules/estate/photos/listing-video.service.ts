import type { StaffRole } from '@buybuild/contracts/types';
import { hasAnyStaffRole } from '../../identity/staff-roles.js';
import type { Readable } from 'node:stream';
import type { ListingVideo, VideoUpload } from '@buybuild/contracts/types';
import { BadRequestError, ConflictError, NotFoundError } from '../../../platform/http/app-error.js';
import { limitAtOnce } from '../../../platform/runtime/at-once.js';
import { matchesSignature, SIGNATURE_BYTES } from '../../../platform/storage/media-signature.js';
import { stripMediaLocation } from '../../../platform/storage/strip-media-location.js';
import { AUDIO_EXTENSION_FOR, VIDEO_EXTENSION_FOR, type StorageService } from '../../../platform/storage/storage.service.js';
import type { EstateRepository, StreamedMediaKind } from '../listings/listings.repository.js';
import { STORAGE_QUOTA_PROBLEM } from '../listings/media-quota.js';

type Repository = Pick<
  EstateRepository,
  | 'discardVideoUpload'
  | 'findListingOwner'
  | 'findVideo'
  | 'findVideoFile'
  | 'findVideoUpload'
  | 'finishVideo'
  | 'removeVideos'
  | 'startVideo'
>;
type Storage = Pick<
  StorageService,
  'appendPiece' | 'headOfPieces' | 'patchPieces' | 'promote' | 'read' | 'readPieces' | 'remove' | 'sizeOf' | 'startPieces'
>;

/** 50MB: a minute or two of phone video, compressed. */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
/** 3MB pieces stay well under the 4.5MB body limit of the Vercel proxy in front of the API. */
export const VIDEO_PIECE_BYTES = 3 * 1024 * 1024;

const LOCKED_STATUSES = new Set(['rejected', 'archived']);

/** What differs between a listing's video and its voice-over; the upload and playback are the same. */
export interface StreamedMedia {
  kind: StreamedMediaKind;
  types: ReadonlyMap<string, string>;
  maxBytes: number;
  /** Where a finished file is served: `/v1/listings/${filesPath}/:id`. */
  filesPath: string;
  typeProblem: string;
  sizeProblem: string;
}

export const LISTING_VIDEO: StreamedMedia = {
  kind: 'video',
  types: VIDEO_EXTENSION_FOR,
  maxBytes: MAX_VIDEO_BYTES,
  filesPath: 'videos',
  typeProblem: 'Send the video as MP4 or WebM.',
  sizeProblem: 'A listing video can be up to 50MB.',
};

/** 10MB: several minutes of speech. */
export const MAX_VOICE_OVER_BYTES = 10 * 1024 * 1024;

export const LISTING_VOICE_OVER: StreamedMedia = {
  kind: 'voice_over',
  types: AUDIO_EXTENSION_FOR,
  maxBytes: MAX_VOICE_OVER_BYTES,
  filesPath: 'voice-overs',
  typeProblem: 'Send the voice-over as MP3, M4A or WebM audio.',
  sizeProblem: 'A voice-over can be up to 10MB.',
};

/** A pending upload untouched this long was abandoned; its pieces are deleted. */
export const ABANDONED_UPLOAD_AGE_MS = 24 * 60 * 60 * 1000;
const SWEEP_BATCH = 100;

/**
 * Deletes abandoned video and voice-over uploads, pieces first and then the
 * row, so a failure leaves the row to be tried again; removing a missing file
 * is not an error, so running it twice, or on two instances, is harmless.
 */
export async function sweepAbandonedUploads(
  repository: Pick<EstateRepository, 'deleteAbandonedUploads' | 'findAbandonedUploads'>,
  storage: Pick<StorageService, 'remove'>,
  now = new Date(),
): Promise<{ swept: number; failures: { id: string; error: unknown }[] }> {
  const before = new Date(now.getTime() - ABANDONED_UPLOAD_AGE_MS);
  const failures: { id: string; error: unknown }[] = [];
  let swept = 0;
  for (;;) {
    const batch = await repository.findAbandonedUploads(before, SWEEP_BATCH);
    const cleared: string[] = [];
    for (const upload of batch) {
      try {
        if (upload.storageKey !== null) await storage.remove(upload.storageKey);
        cleared.push(upload.id);
      } catch (error) {
        failures.push({ id: upload.id, error });
      }
    }
    const deleted = await repository.deleteAbandonedUploads(cleared);
    swept += deleted;
    // A short batch was the last; one that cleared nothing would only come back the same.
    if (batch.length < SWEEP_BATCH || deleted === 0) return { swept, failures };
  }
}

interface Viewer {
  id: string;
  staffRoles: readonly StaffRole[];
}

/**
 * One video per listing, uploaded in pieces and played with byte ranges.
 *
 * Pending uploads are listing_media rows with an empty url, so any API
 * instance can take the next piece; finishing one sets the url and replaces
 * the listing's earlier video.
 */
export class ListingVideoService {
  /**
   * Finishes under way, so a repeat that arrives meanwhile shares the answer
   * instead of doing the work twice. Per process: a repeat that reaches another
   * one works on the same pieces, and `finish` lets the database pick one.
   */
  private readonly finishing = new Map<string, Promise<ListingVideo>>();

  /**
   * A finish reads the whole file back, so each process joins one upload of this
   * kind at a time (a replica: one per process). The line has no cap: a waiting
   * finish holds no file, and refusing it would mean sending the whole file again.
   */
  private readonly joins = limitAtOnce(1, Infinity);

  constructor(
    private readonly repository: Repository,
    private readonly storage: Storage,
    private readonly media: StreamedMedia = LISTING_VIDEO,
    /** Drops the listing's cached public page, so a change shows at once. */
    private readonly forgetPublic?: (listingCode: string) => Promise<void>,
  ) {}

  private url(id: string): string {
    return `/v1/listings/${this.media.filesPath}/${id}`;
  }

  /** The owner's finished video, for the edit form. */
  async mine(listingId: string, userId: string): Promise<ListingVideo | null> {
    await this.ownListing(listingId, userId);
    return this.toVideo(await this.repository.findVideo(listingId, this.media.kind));
  }

  async start(listingId: string, userId: string, body: { contentType: unknown; sizeBytes: unknown }): Promise<VideoUpload> {
    await this.ownListing(listingId, userId, true);
    const contentType = typeof body.contentType === 'string' ? body.contentType : '';
    const sizeBytes = Number(body.sizeBytes);
    if (!this.media.types.has(contentType)) {
      throw new BadRequestError('FILE_TYPE_NOT_ALLOWED', this.media.typeProblem);
    }
    if (!Number.isInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > this.media.maxBytes) {
      throw new BadRequestError('FILE_TOO_LARGE', this.media.sizeProblem);
    }

    const storageKey = await this.storage.startPieces(contentType);
    const { id, staleKeys } = await this.repository.startVideo(
      listingId,
      { storageKey, contentType, sizeBytes },
      this.media.kind,
      userId,
    ).catch(async (error: unknown) => {
      await this.storage.remove(storageKey);
      throw error;
    });
    await Promise.all(staleKeys.map((key) => this.storage.remove(key)));
    if (id === null) {
      await this.storage.remove(storageKey);
      throw new ConflictError('STORAGE_QUOTA_EXCEEDED', STORAGE_QUOTA_PROBLEM);
    }
    return { uploadId: id, pieceBytes: VIDEO_PIECE_BYTES };
  }

  async piece(listingId: string, userId: string, uploadId: string, index: number, bytes: Buffer): Promise<void> {
    const upload = await this.ownUpload(listingId, userId, uploadId);
    const offset = index * VIDEO_PIECE_BYTES;
    if (!Number.isInteger(index) || index < 0 || bytes.length === 0 || bytes.length > VIDEO_PIECE_BYTES) {
      throw new BadRequestError('PIECE_INVALID', 'That piece is the wrong size.');
    }
    if (offset + bytes.length > upload.sizeBytes) {
      throw new BadRequestError('PIECE_INVALID', 'That piece runs past the end of the video.');
    }
    await this.storage.appendPiece(upload.storageKey, offset, bytes);
    // Deleted while the piece was on its way (the account, the listing, a newer
    // start): no row points at the file now, so nothing else would clear it.
    if ((await this.repository.findVideoUpload(uploadId, this.media.kind)) === null) {
      await this.storage.remove(upload.storageKey);
      throw new NotFoundError('UPLOAD_NOT_FOUND', 'That upload is not here. Start again.');
    }
  }

  /** Safe to ask again: a finished upload answers as it did the first time. */
  async complete(listingId: string, userId: string, uploadId: string): Promise<ListingVideo> {
    // Before anyone shares an answer: it must be this account's listing.
    await this.ownListing(listingId, userId, true);
    const key = `${listingId}/${uploadId}`;
    let running = this.finishing.get(key);
    if (!running) {
      running = this.finish(listingId, userId, uploadId).finally(() => this.finishing.delete(key));
      this.finishing.set(key, running);
    }
    return running;
  }

  /**
   * The pieces are deleted only after the database has the finished file. So
   * several processes may do this at once, and whatever goes wrong in one
   * because another has finished and cleared the pieces is not a failure.
   */
  private async finish(listingId: string, userId: string, uploadId: string): Promise<ListingVideo> {
    const done = await this.finished(listingId, uploadId);
    if (done) return done;
    try {
      return await this.joins(() => this.join(listingId, userId, uploadId));
    } catch (error) {
      const theirs = await this.finished(listingId, uploadId);
      if (theirs) return theirs;
      throw error;
    }
  }

  private async join(listingId: string, userId: string, uploadId: string): Promise<ListingVideo> {
    const upload = await this.ownUpload(listingId, userId, uploadId);
    if ((await this.storage.sizeOf(upload.storageKey)) !== upload.sizeBytes) {
      throw new ConflictError('UPLOAD_INCOMPLETE', 'Some of the video has not arrived yet.');
    }
    // The declared type is the sender's word; the first bytes are the file's.
    const head = await this.storage.headOfPieces(upload.storageKey, SIGNATURE_BYTES);
    const discard = async () => {
      await this.storage.remove(upload.storageKey);
      await this.repository.discardVideoUpload(uploadId);
    };
    if (!matchesSignature(upload.contentType ?? '', head)) {
      await discard();
      throw new BadRequestError('FILE_TYPE_NOT_ALLOWED', this.media.typeProblem);
    }
    // Before it is public: a phone's video can carry where it was filmed.
    const key = upload.storageKey;
    await stripMediaLocation(
      {
        size: upload.sizeBytes,
        read: (start, length) => this.storage.readPieces(key, start, length),
        write: (offset, bytes) => this.storage.patchPieces(key, offset, bytes),
      },
      upload.contentType ?? '',
    ).catch(async (error: unknown) => {
      // The file's own fault, so asking again cannot end differently.
      if (error instanceof BadRequestError) await discard();
      throw error;
    });
    const storageKey = await this.storage.promote(upload.storageKey, 'listings', true);
    const url = this.url(uploadId);
    const oldKeys = await this.repository
      .finishVideo(uploadId, listingId, storageKey, url, this.media.kind)
      .catch(async (error: unknown) => {
        // Still pending, so nothing points at the copy. Otherwise it may be the listing's video: keep it.
        const pending = await this.repository.findVideoUpload(uploadId, this.media.kind);
        if (pending) await this.storage.remove(storageKey);
        throw error;
      });
    if (oldKeys === null) {
      // Another process finished it first and its file is the listing's, or the upload was deleted.
      await this.storage.remove(storageKey);
      throw new NotFoundError('UPLOAD_NOT_FOUND', 'That upload is not here. Start again.');
    }
    await Promise.all(oldKeys.map((key) => this.storage.remove(key)));
    await this.forgetPublic?.(upload.listingCode);
    return { id: uploadId, url, contentType: upload.contentType as ListingVideo['contentType'] };
  }

  async remove(listingId: string, userId: string): Promise<void> {
    const { listingCode } = await this.ownListing(listingId, userId);
    const keys = await this.repository.removeVideos(listingId, this.media.kind);
    await Promise.all(keys.map((key) => this.storage.remove(key)));
    await this.forgetPublic?.(listingCode);
  }

  /**
   * Public on a listing whose page is public, unless an admin removed it;
   * otherwise its poster or an admin. Same 404 either way.
   */
  async file(
    videoId: string,
    viewer: Viewer | null,
    range?: { start: number; end: number },
  ): Promise<{ contentType: string; sizeBytes: number; stream: Readable }> {
    const video = await this.repository.findVideoFile(videoId, this.media.kind);
    const visible =
      video !== null &&
      video.storageKey !== null &&
      // Like a photo: once a moderator removes it, only its poster and moderators can still play it.
      ((video.removedAt === null && (video.listingStatus === 'published' || video.listingStatus === 'unavailable')) ||
        (viewer !== null && hasAnyStaffRole(viewer.staffRoles, ['moderator'])) ||
        viewer?.id === video.postedByUserId);
    if (!visible || video.storageKey === null) {
      throw new NotFoundError('VIDEO_NOT_FOUND', 'No such video.');
    }
    return this.storage.read(video.storageKey, range);
  }

  /** The total size, for a Range header that needs it before reading. */
  async size(videoId: string, viewer: Viewer | null): Promise<number> {
    const { sizeBytes, stream } = await this.file(videoId, viewer);
    stream.destroy();
    return sizeBytes;
  }

  toVideo(row: { id: string; url: string; contentType: string | null } | null): ListingVideo | null {
    if (row === null || !this.media.types.has(row.contentType ?? '')) return null;
    return { id: row.id, url: row.url, contentType: row.contentType as ListingVideo['contentType'] };
  }

  /** This upload, if it is already the listing's finished file. */
  private async finished(listingId: string, uploadId: string): Promise<ListingVideo | null> {
    const video = await this.repository.findVideo(listingId, this.media.kind);
    return video?.id === uploadId ? this.toVideo(video) : null;
  }

  private async ownUpload(listingId: string, userId: string, uploadId: string) {
    const { listingCode } = await this.ownListing(listingId, userId, true);
    const upload = await this.repository.findVideoUpload(uploadId, this.media.kind);
    if (upload === null || upload.listingId !== listingId || upload.storageKey === null || upload.sizeBytes === null) {
      throw new NotFoundError('UPLOAD_NOT_FOUND', 'That upload is not here. Start again.');
    }
    return { listingCode, storageKey: upload.storageKey, sizeBytes: upload.sizeBytes, contentType: upload.contentType ?? '' };
  }

  /** Someone else's listing is "not found", never "forbidden". */
  private async ownListing(listingId: string, userId: string, mustBeOpen = false) {
    const listing = await this.repository.findListingOwner(listingId);
    if (listing === null || listing.postedByUserId !== userId) {
      throw new NotFoundError('LISTING_NOT_FOUND', 'No such listing.');
    }
    if (mustBeOpen && LOCKED_STATUSES.has(listing.status)) {
      throw new ConflictError('LISTING_LOCKED', 'This listing can no longer be changed.');
    }
    return listing;
  }
}
