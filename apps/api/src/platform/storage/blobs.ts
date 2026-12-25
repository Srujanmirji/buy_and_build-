import type { Readable } from 'node:stream';

/**
 * Where bytes physically live: a folder on a volume, or an R2 bucket.
 *
 * Deliberately dumb. Everything that decides what may be stored, under what
 * key and as what type is StorageService's; a backend only keeps and returns
 * bytes under keys it is handed, already checked.
 */
export interface Blobs {
  put(key: string, bytes: Buffer, contentType: string): Promise<void>;

  /** The bytes, or null when there is no such file. `sizeBytes` is the whole file even for a range. */
  get(
    key: string,
    range?: { start: number; end: number },
  ): Promise<{ stream: Readable; sizeBytes: number } | null>;

  /** Gone is gone: removing what is not there is not an error. Takes any pieces of an unfinished upload too. */
  remove(key: string): Promise<void>;

  /** An upload that will arrive in pieces. */
  startPieces(key: string): Promise<void>;

  /** Adds a piece at `offset`, which must be where the upload now ends. Returns the new size. */
  appendPiece(key: string, offset: number, bytes: Buffer): Promise<number>;

  /** Bytes arrived so far. */
  sizeOf(key: string): Promise<number>;

  /** Up to `length` bytes from the start of an unfinished upload; empty when nothing has arrived. */
  headOfPieces(key: string, length: number): Promise<Buffer>;

  /** Up to `length` bytes of an unfinished upload from `start`; short at its end. */
  readPieces(key: string, start: number, length: number): Promise<Buffer>;

  /** Overwrites bytes already in an unfinished upload at `offset`. Never makes it longer. */
  patchPieces(key: string, offset: number, bytes: Buffer): Promise<void>;

  /** Writes over a finished file that is already there. */
  replace(key: string, bytes: Buffer, contentType: string): Promise<void>;

  /** Turns the pieces under `key` into one file at `next`, and forgets `key` unless told to keep it. */
  finishPieces(key: string, next: string, contentType: string, keepPieces: boolean): Promise<void>;
}
