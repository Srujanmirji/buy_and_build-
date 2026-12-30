import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';

import { BadRequestError, NotFoundError } from '../http/app-error.js';
import type { Blobs } from './blobs.js';
import { DiskBlobs } from './disk-blobs.js';
import { PHOTO_WIDTHS, type PhotoWidth } from './photo-sizes.js';

/**
 * Where bytes live. The only place in this codebase that knows.
 *
 * Three things were blocked on there being nowhere to put a file: the seller
 * application wizard collects Aadhaar, PAN, GST and a cancelled cheque and
 * throws them away; the driver app cannot photograph a delivery; and 492
 * imported products point their images at a competitor's CDN.
 *
 * The bytes sit in a Cloudflare R2 bucket when the R2 settings are present,
 * and in a directory otherwise (the Railway volume, a laptop, a test) — see
 * docs/architecture/r2-storage.md. This class decides what may be stored and
 * under what key; a Blobs backend only keeps the bytes. Do not import a
 * storage SDK anywhere else — that is what would make the choice permanent.
 *
 * NOTE for whoever wires the read route: serve `contentType` as given and add
 * `X-Content-Type-Options: nosniff`. Without it a browser may sniff its own
 * type out of the bytes and ignore the allowlist below.
 */

/** What may be stored, and the extension each is written as. */
const EXTENSION_FOR = new Map<string, string>([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['application/pdf', 'pdf'],
]);

/**
 * Video arrives in pieces through appendPiece, never through save, so the 8MB
 * single-file path cannot store one. Kept apart from EXTENSION_FOR for that.
 */
export const VIDEO_EXTENSION_FOR = new Map<string, string>([
  ['video/mp4', 'mp4'],
  ['video/webm', 'webm'],
]);

/** A spoken description of a listing: recorded in the browser (WebM, MP4) or an MP3. Also sent in pieces. */
export const AUDIO_EXTENSION_FOR = new Map<string, string>([
  ['audio/webm', 'weba'],
  ['audio/mp4', 'm4a'],
  ['audio/mpeg', 'mp3'],
]);

const TYPE_FOR = new Map(
  [...EXTENSION_FOR, ...VIDEO_EXTENSION_FOR, ...AUDIO_EXTENSION_FOR].map(([type, ext]) => [
    ext,
    type,
  ]),
);

/**
 * SVG is deliberately absent. It is an image everywhere else and a script
 * container here — one served from our own origin could read a logged-in
 * admin's session.
 */
const FOLDERS = [
  'kyc',
  'deliveries',
  'products',
  'listings',
  'service_requests',
  'professional_portfolio',
  'projects',
  'ads',
  'uploads',
] as const;
export type StorageFolder = (typeof FOLDERS)[number];

/** A phone photo is 2-4MB. Beyond this is a mistake or an attempt to fill the disk. */
const MAX_BYTES = 8 * 1024 * 1024;

const PDF_HEADER_WITHIN = 1024;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * The one shape a key may have: `folder/uuid.ext`.
 *
 * Keys are generated here, never supplied, so anything failing this arrived
 * from somewhere it should not have. Checked before the path is built, and the
 * resolved path is checked again after — `..` in a key is the oldest way to
 * read a file that is none of the caller's business.
 */
const KEY_PATTERN = new RegExp(
  `^(${FOLDERS.join('|')})/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}` +
    `\\.(${[...TYPE_FOR.keys()].join('|')})$`,
);

/**
 * A smaller copy of a photo, kept beside it: `folder/uuid.w480.webp`.
 * Made here from a key that already passed KEY_PATTERN, never supplied.
 */
const SIZED_KEY_PATTERN = new RegExp(
  `^(${FOLDERS.join('|')})/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}` +
    `\\.w(${PHOTO_WIDTHS.join('|')})\\.webp$`,
);

function sizedKey(key: string, width: PhotoWidth): string {
  const original = checked(key);
  const next = `${original.slice(0, original.lastIndexOf('.'))}.w${width}.webp`;
  if (!SIZED_KEY_PATTERN.test(next)) {
    throw new BadRequestError('FILE_KEY_INVALID', 'That is not a file reference.');
  }
  return next;
}

export interface StoredFile {
  /** What to persist against the row. Opaque; only this module reads it. */
  key: string;
  contentType: string;
  sizeBytes: number;
}

export class StorageService {
  private readonly blobs: Blobs;

  /**
   * A path is a directory on disk; anything else is the backend to use.
   * `onRemovalFailed` keeps a key whose file would not delete, to try again.
   */
  constructor(
    backend: string | Blobs,
    private readonly onRemovalFailed?: (key: string, error: unknown) => Promise<void>,
  ) {
    this.blobs = typeof backend === 'string' ? new DiskBlobs(backend) : backend;
  }

  async save(folder: StorageFolder, bytes: Buffer, contentType: string): Promise<StoredFile> {
    const extension = EXTENSION_FOR.get(contentType.split(';')[0]?.trim().toLowerCase() ?? '');

    if (extension === undefined) {
      throw new BadRequestError(
        'FILE_TYPE_NOT_ALLOWED',
        `A ${contentType} file cannot be stored. Allowed: JPEG, PNG, WebP, PDF.`,
      );
    }
    if (bytes.length === 0) {
      throw new BadRequestError('FILE_EMPTY', 'That file is empty.');
    }
    if (bytes.length > MAX_BYTES) {
      throw new BadRequestError(
        'FILE_TOO_LARGE',
        `That file is ${Math.round(bytes.length / 1024 / 1024)}MB. The limit is 8MB.`,
      );
    }

    // Some scanners put a few bytes first, and PDF readers look this far for the header.
    if (extension === 'pdf' && !bytes.subarray(0, PDF_HEADER_WITHIN).includes('%PDF-')) {
      throw new BadRequestError('PDF_UNREADABLE', 'That PDF could not be read. Try another one.');
    }

    const key = checked(`${folder}/${randomUUID()}.${extension}`);
    const type = TYPE_FOR.get(extension) as string;
    await this.blobs.put(key, bytes, type);

    return { key, contentType: type, sizeBytes: bytes.length };
  }

  /**
   * A new upload for a video or voice-over that will arrive in pieces, in
   * `uploads` until it is finished.
   */
  async startPieces(contentType: string): Promise<string> {
    const extension = VIDEO_EXTENSION_FOR.get(contentType) ?? AUDIO_EXTENSION_FOR.get(contentType);
    if (extension === undefined) {
      throw new BadRequestError('FILE_TYPE_NOT_ALLOWED', 'That file type cannot be uploaded.');
    }
    const key = checked(`uploads/${randomUUID()}.${extension}`);
    await this.blobs.startPieces(key);
    return key;
  }

  /**
   * Adds a piece at `offset`, which must be where the upload now ends: a piece
   * sent twice, or out of order, is refused rather than written twice.
   */
  async appendPiece(key: string, offset: number, bytes: Buffer): Promise<number> {
    return this.blobs.appendPiece(checked(key), offset, bytes);
  }

  /** The size a piecewise upload has reached. */
  async sizeOf(key: string): Promise<number> {
    return this.blobs.sizeOf(checked(key));
  }

  /** The first bytes of a piecewise upload, for checking what it really is. */
  async headOfPieces(key: string, length: number): Promise<Buffer> {
    return this.blobs.headOfPieces(checked(key), length);
  }

  /** Up to `length` bytes of a piecewise upload from `start`, for walking its structure. */
  async readPieces(key: string, start: number, length: number): Promise<Buffer> {
    return this.blobs.readPieces(checked(key), start, length);
  }

  /** Overwrites bytes inside a piecewise upload, before it is promoted. Never changes its size. */
  async patchPieces(key: string, offset: number, bytes: Buffer): Promise<void> {
    await this.blobs.patchPieces(checked(key), offset, bytes);
  }

  /** Writes new bytes over a stored file, keeping its key and type. For one-off repairs. */
  async replace(key: string, bytes: Buffer): Promise<void> {
    const extension = checked(key).slice(key.lastIndexOf('.') + 1);
    await this.blobs.replace(key, bytes, TYPE_FOR.get(extension) as string);
  }

  /**
   * Moves a finished upload into `folder`, under a fresh name. With
   * `keepPieces` it is copied, for a caller that removes the upload itself.
   */
  async promote(key: string, folder: StorageFolder, keepPieces = false): Promise<string> {
    const extension = checked(key).slice(key.lastIndexOf('.') + 1);
    const next = checked(`${folder}/${randomUUID()}.${extension}`);
    await this.blobs.finishPieces(key, next, TYPE_FOR.get(extension) as string, keepPieces);
    return next;
  }

  async read(
    key: string,
    range?: { start: number; end: number },
  ): Promise<{ stream: Readable; contentType: string; sizeBytes: number }> {
    const file = await this.blobs.get(checked(key), range);
    if (file === null) throw new NotFoundError('FILE_NOT_FOUND', 'That file is not here.');

    const extension = key.slice(key.lastIndexOf('.') + 1);
    return {
      stream: file.stream,
      contentType: TYPE_FOR.get(extension) as string,
      sizeBytes: file.sizeBytes,
    };
  }

  /**
   * Deleting something already gone is not an error — the caller wanted it gone.
   * A delete that fails is kept for later (`onRemovalFailed`) rather than
   * thrown: by then the row is gone, so the person could not ask again.
   */
  async remove(key: string): Promise<void> {
    checked(key);
    try {
      await this.removeNow(key);
    } catch (error) {
      if (!this.onRemovalFailed) throw error;
      await this.onRemovalFailed(key, error);
    }
  }

  /**
   * As remove, but a failure is thrown: for the retry, which must know.
   * A photo's smaller copies go with it: nothing else points at them.
   */
  async removeNow(key: string): Promise<void> {
    await this.blobs.remove(checked(key));
    if (contentTypeOf(key)?.startsWith('image/')) await this.removeSized(key);
  }

  /**
   * Notes that an account was erased, outside the database, so that a restore
   * can erase it again (docs/engineering/runbooks/restore.md). One object per
   * account, `erased-accounts/<user id>`: not a file key, so nothing serves it.
   */
  async recordErasedAccount(userId: string): Promise<void> {
    if (!UUID_PATTERN.test(userId)) {
      throw new BadRequestError('FILE_KEY_INVALID', 'That is not a file reference.');
    }
    const at = Buffer.from(new Date().toISOString());
    await this.blobs.put(`erased-accounts/${userId}`, at, 'text/plain');
  }

  /** Stores a smaller WebP copy of the photo under `key`. */
  async saveSized(key: string, width: PhotoWidth, bytes: Buffer): Promise<void> {
    await this.blobs.put(sizedKey(key, width), bytes, 'image/webp');
  }

  /**
   * The copy at `width`, or null when it was never made — photos stored
   * before copies existed, until the backfill reaches them.
   */
  async readSized(
    key: string,
    width: PhotoWidth,
  ): Promise<{ stream: Readable; contentType: string; sizeBytes: number } | null> {
    const file = await this.blobs.get(sizedKey(key, width));
    return file === null ? null : { stream: file.stream, contentType: 'image/webp', sizeBytes: file.sizeBytes };
  }

  /** Every copy of the photo under `key`; missing ones are not an error. */
  private async removeSized(key: string): Promise<void> {
    await Promise.all(PHOTO_WIDTHS.map((width) => this.blobs.remove(sizedKey(key, width))));
  }
}

/** A key this module could have made: `folder/uuid.ext`. */
export function isFileKey(key: string): boolean {
  return KEY_PATTERN.test(key);
}

/** The type a key's file is served as, from its extension. */
export function contentTypeOf(key: string): string | undefined {
  return TYPE_FOR.get(key.slice(key.lastIndexOf('.') + 1));
}

/**
 * The one check every key passes before any backend sees it. Keys are made
 * here, never supplied, so a key of any other shape came from somewhere it
 * should not have — `..` in a key is the oldest way to read someone else's file.
 */
function checked(key: string): string {
  if (!KEY_PATTERN.test(key)) {
    throw new BadRequestError('FILE_KEY_INVALID', 'That is not a file reference.');
  }
  return key;
}
