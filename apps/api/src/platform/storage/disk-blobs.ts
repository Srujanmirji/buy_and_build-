import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, open, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { BadRequestError, ConflictError, NotFoundError } from '../http/app-error.js';
import type { Blobs } from './blobs.js';

/** A directory on the Railway volume. */
export class DiskBlobs implements Blobs {
  private readonly root: string;

  constructor(root: string) {
    // Resolved once so every later comparison is against an absolute path.
    this.root = path.resolve(root);
  }

  async put(key: string, bytes: Buffer): Promise<void> {
    const target = this.pathFor(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: 'wx' });
  }

  async get(key: string, range?: { start: number; end: number }) {
    const target = this.pathFor(key);
    const info = await stat(target).catch(() => null);
    if (info === null || !info.isFile()) return null;
    return { stream: createReadStream(target, range), sizeBytes: info.size };
  }

  async remove(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true });
  }

  async startPieces(key: string): Promise<void> {
    const target = this.pathFor(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, Buffer.alloc(0), { flag: 'wx' });
  }

  async appendPiece(key: string, offset: number, bytes: Buffer): Promise<number> {
    const target = this.pathFor(key);
    const info = await stat(target).catch(() => null);
    if (info === null) throw new NotFoundError('UPLOAD_NOT_FOUND', 'That upload is not here.');
    if (info.size !== offset) {
      throw new ConflictError(
        'PIECE_OUT_OF_ORDER',
        `Expected the piece starting at byte ${info.size}.`,
      );
    }
    // Written at its offset, not appended: pieces racing for the same offset
    // overwrite one another, so the file never outgrows what piece() allowed.
    // shortcut: a delayed racer can still rewrite bytes complete() already
    // checked, the same as R2's same-index part overwrite; a per-upload lock
    // would close both if a second instance or untrusted uploader appears.
    const file = await open(target, 'r+');
    try {
      let written = 0;
      while (written < bytes.length) {
        written += (await file.write(bytes, written, bytes.length - written, offset + written)).bytesWritten;
      }
    } finally {
      await file.close();
    }
    return offset + bytes.length;
  }

  async sizeOf(key: string): Promise<number> {
    const info = await stat(this.pathFor(key)).catch(() => null);
    if (info === null) throw new NotFoundError('UPLOAD_NOT_FOUND', 'That upload is not here.');
    return info.size;
  }

  async headOfPieces(key: string, length: number): Promise<Buffer> {
    return this.readPieces(key, 0, length);
  }

  async readPieces(key: string, start: number, length: number): Promise<Buffer> {
    const file = await open(this.pathFor(key), 'r');
    try {
      const { bytesRead, buffer } = await file.read(Buffer.alloc(length), 0, length, start);
      return buffer.subarray(0, bytesRead);
    } finally {
      await file.close();
    }
  }

  async patchPieces(key: string, offset: number, bytes: Buffer): Promise<void> {
    const file = await open(this.pathFor(key), 'r+');
    try {
      if (offset < 0 || offset + bytes.length > (await file.stat()).size) {
        throw new BadRequestError('PATCH_OUT_OF_RANGE', 'That change runs past the end of the file.');
      }
      await file.write(bytes, 0, bytes.length, offset);
    } finally {
      await file.close();
    }
  }

  async replace(key: string, bytes: Buffer): Promise<void> {
    // Written beside it, then renamed over it: a reader never sees half a file.
    const target = this.pathFor(key);
    const temp = `${target}.${randomUUID()}.tmp`;
    await writeFile(temp, bytes, { flag: 'wx' });
    await rename(temp, target);
  }

  async finishPieces(
    key: string,
    next: string,
    _contentType: string,
    keepPieces: boolean,
  ): Promise<void> {
    const target = this.pathFor(next);
    await mkdir(path.dirname(target), { recursive: true });
    await (keepPieces ? copyFile : rename)(this.pathFor(key), target);
  }

  /**
   * Key to absolute path, refusing anything that would leave the root.
   *
   * StorageService has already checked the key's shape; this is the second
   * lock, the one that catches a future edit that loosens the first.
   */
  private pathFor(key: string): string {
    const resolved = path.resolve(this.root, key);

    if (resolved !== this.root && !resolved.startsWith(this.root + path.sep)) {
      throw new BadRequestError('FILE_KEY_INVALID', 'That is not a file reference.');
    }

    return resolved;
  }
}
