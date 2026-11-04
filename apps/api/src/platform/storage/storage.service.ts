import { createReadStream, type ReadStream } from 'node:fs';
import { appendFile, mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

import { BadRequestError, ConflictError, NotFoundError } from '../http/app-error.js';

/**
 * Where bytes live. The only place in this codebase that knows.
 *
 * Three things were blocked on there being nowhere to put a file: the seller
 * application wizard collects Aadhaar, PAN, GST and a cancelled cheque and
 * throws them away; the driver app cannot photograph a delivery; and 492
 * imported products point their images at a competitor's CDN.
 *
 * It is a directory on a Railway volume, not a bucket — see
 * docs/driver-app/ARCHITECTURE.md for why, and for the ceilings that choice
 * has (one replica, and a single disk holding the evidence in damage claims).
 *
 * The interface is `save` / `read` / `remove` and nothing else, so swapping the
 * volume for R2 later is this file and an environment variable. Do not import
 * a storage SDK anywhere else — that is what would make the choice permanent.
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
  [...EXTENSION_FOR, ...VIDEO_EXTENSION_FOR, ...AUDIO_EXTENSION_FOR].map(([type, ext]) => [ext, type]),
);

/**
 * SVG is deliberately absent. It is an image everywhere else and a script
 * container here — one served from our own origin could read a logged-in
 * admin's session.
 */
const FOLDERS = ['kyc', 'deliveries', 'products', 'listings', 'projects', 'uploads'] as const;
export type StorageFolder = (typeof FOLDERS)[number];

/** A phone photo is 2-4MB. Beyond this is a mistake or an attempt to fill the disk. */
const MAX_BYTES = 8 * 1024 * 1024;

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

export interface StoredFile {
  /** What to persist against the row. Opaque; only this module reads it. */
  key: string;
  contentType: string;
  sizeBytes: number;
}

export class StorageService {
  private readonly root: string;

  constructor(root: string) {
    // Resolved once so every later comparison is against an absolute path.
    this.root = path.resolve(root);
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

    const key = `${folder}/${randomUUID()}.${extension}`;
    const target = this.pathFor(key);

    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: 'wx' });

    return { key, contentType: TYPE_FOR.get(extension) as string, sizeBytes: bytes.length };
  }

  /**
   * A new, empty file for a video that will arrive in pieces, in `uploads`
   * until it is finished.
   */
  async startPieces(contentType: string): Promise<string> {
    const extension = VIDEO_EXTENSION_FOR.get(contentType) ?? AUDIO_EXTENSION_FOR.get(contentType);
    if (extension === undefined) {
      throw new BadRequestError('FILE_TYPE_NOT_ALLOWED', 'That file type cannot be uploaded.');
    }
    const key = `uploads/${randomUUID()}.${extension}`;
    const target = this.pathFor(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, Buffer.alloc(0), { flag: 'wx' });
    return key;
  }

  /**
   * Adds a piece at `offset`, which must be where the file now ends: a piece
   * sent twice, or out of order, is refused rather than written twice.
   */
  async appendPiece(key: string, offset: number, bytes: Buffer): Promise<number> {
    const target = this.pathFor(key);
    const info = await stat(target).catch(() => null);
    if (info === null) throw new NotFoundError('UPLOAD_NOT_FOUND', 'That upload is not here.');
    if (info.size !== offset) {
      throw new ConflictError('PIECE_OUT_OF_ORDER', `Expected the piece starting at byte ${info.size}.`);
    }
    await appendFile(target, bytes);
    return info.size + bytes.length;
  }

  /** The size a piecewise upload has reached. */
  async sizeOf(key: string): Promise<number> {
    const info = await stat(this.pathFor(key)).catch(() => null);
    if (info === null) throw new NotFoundError('UPLOAD_NOT_FOUND', 'That upload is not here.');
    return info.size;
  }

  /** Moves a finished upload into `folder`, under a fresh name. */
  async promote(key: string, folder: StorageFolder): Promise<string> {
    const next = `${folder}/${randomUUID()}${key.slice(key.lastIndexOf('.'))}`;
    const target = this.pathFor(next);
    await mkdir(path.dirname(target), { recursive: true });
    await rename(this.pathFor(key), target);
    return next;
  }

  async read(
    key: string,
    range?: { start: number; end: number },
  ): Promise<{ stream: ReadStream; contentType: string; sizeBytes: number }> {
    const target = this.pathFor(key);

    const info = await stat(target).catch(() => null);
    if (info === null || !info.isFile()) {
      throw new NotFoundError('FILE_NOT_FOUND', 'That file is not here.');
    }

    const extension = key.slice(key.lastIndexOf('.') + 1);

    return {
      stream: createReadStream(target, range),
      contentType: TYPE_FOR.get(extension) as string,
      sizeBytes: info.size,
    };
  }

  /** Deleting something already gone is not an error — the caller wanted it gone. */
  async remove(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true });
  }

  /**
   * Key to absolute path, refusing anything that would leave the root.
   *
   * Two checks rather than one on purpose. The pattern is the real defence and
   * the containment check is what catches a future edit that loosens it.
   */
  private pathFor(key: string): string {
    if (!KEY_PATTERN.test(key)) {
      throw new BadRequestError('FILE_KEY_INVALID', 'That is not a file reference.');
    }

    const resolved = path.resolve(this.root, key);

    if (resolved !== this.root && !resolved.startsWith(this.root + path.sep)) {
      throw new BadRequestError('FILE_KEY_INVALID', 'That is not a file reference.');
    }

    return resolved;
  }
}
