import { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

import { ConflictError } from '../http/app-error.js';
import { timed } from '../observability/outbound.js';
import type { Blobs } from './blobs.js';

/** The one method of an S3 client used here, so a test can stand in for the network. */
export interface S3Like {
  send(command: unknown, options?: { requestTimeout: number }): Promise<unknown>;
}

/**
 * The limit on a whole-file write, in place of the client's: it counts the time
 * the file takes to send, and a joined video is up to 50MB.
 */
const PUT_TIMEOUT_MS = 60_000;
/** Up to this size sending takes no time, so the client's own limit stands. */
const SMALL_PUT_BYTES = 64 * 1024;

/**
 * The four R2 settings, or null if none are set. Some but not all is a
 * mistake worth stopping for: quietly falling back to the disk would put
 * new uploads somewhere production does not look.
 */
export function r2Settings(env: Record<string, string | undefined>): Config | null {
  const values = {
    accountId: env.R2_ACCOUNT_ID?.trim() ?? '',
    accessKeyId: env.R2_ACCESS_KEY_ID?.trim() ?? '',
    secretAccessKey: env.R2_SECRET_ACCESS_KEY?.trim() ?? '',
    bucket: env.R2_BUCKET?.trim() ?? '',
  };
  const present = Object.values(values).filter(Boolean).length;
  if (present === 0) return null;
  if (present < 4) {
    throw new Error(
      'Set all four of R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET, or none',
    );
  }
  return values;
}

interface Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

const PART_PAD = 5;
const partKey = (key: string, index: number) =>
  `${key}.parts/${String(index).padStart(PART_PAD, '0')}`;
const partsPrefix = (key: string) => `${key}.parts/`;

function isMissing(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name;
  return (
    name === 'NoSuchKey' ||
    name === 'NotFound' ||
    (error as { $metadata?: { httpStatusCode?: number } } | null)?.$metadata?.httpStatusCode === 404
  );
}

/**
 * The wait for the next part of a file the server is reading for itself. Not
 * for a stream sent to a visitor: a paused video player takes nothing for a
 * long time, and that is no fault.
 */
const SILENT_BODY_MS = 12_000;

/** All of a stored file's body, failing if storage stops sending it. */
async function readWhole(body: Readable | undefined, silentMs: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  if (!body) return Buffer.alloc(0);
  const timer = setTimeout(
    () => body.destroy(new DOMException('Storage stopped sending the file.', 'TimeoutError')),
    silentMs,
  );
  try {
    for await (const chunk of body) {
      timer.refresh();
      chunks.push(Buffer.from(chunk as Uint8Array));
    }
  } finally {
    clearTimeout(timer);
  }
  return Buffer.concat(chunks);
}

/** How the S3 client reaches R2; exported so a test can point the same options at its own server. */
export function r2ClientOptions(config: Config) {
  return {
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    // An R2 that stops answering must fail the call, not queue every later one
    // behind it. Two attempts finish inside the web proxy's 30 seconds.
    maxAttempts: 2,
    // The limit is on the wait for R2's answer (throwOnRequestTimeout, or it
    // only logs a warning), so a slow download already under way is not cut.
    // Not socketTimeout: it also cuts a video whose player has paused reading.
    requestHandler: { connectionTimeout: 3_000, requestTimeout: 12_000, throwOnRequestTimeout: true },
  };
}

/**
 * A Cloudflare R2 bucket, spoken to over its S3 API.
 *
 * Pieces of an unfinished upload are objects of their own under
 * `<key>.parts/`, joined into one object when it finishes: S3 multipart
 * uploads need pieces of at least 5MB and ours are 3MB. A finished video is
 * joined in memory, which is fine at the 50MB limit.
 */
export class R2Blobs implements Blobs {
  private readonly client: S3Like;
  private readonly bucket: string;

  private readonly silentMs: number;

  constructor(config: Config, client?: S3Like, silentMs = SILENT_BODY_MS) {
    this.silentMs = silentMs;
    this.bucket = config.bucket;
    const s3: S3Like = client ?? new S3Client(r2ClientOptions(config));
    this.client = { send: (command, options) => timed('r2', () => s3.send(command, options)) };
  }

  async put(key: string, bytes: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: bytes,
        ContentType: contentType,
      }),
      bytes.length > SMALL_PUT_BYTES ? { requestTimeout: PUT_TIMEOUT_MS } : undefined,
    );
  }

  async get(key: string, range?: { start: number; end: number }) {
    try {
      const out = (await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Range: range ? `bytes=${range.start}-${range.end}` : undefined,
        }),
      )) as { Body?: Readable; ContentLength?: number; ContentRange?: string };
      if (!out.Body) return null;
      // For a range, R2 reports the piece's length and the whole file's in ContentRange ("bytes 0-9/100").
      const total = out.ContentRange?.match(/\/(\d+)$/)?.[1];
      return { stream: out.Body, sizeBytes: total ? Number(total) : (out.ContentLength ?? 0) };
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  /** The stored size, or null if the object is not there. For the copy script, to skip what is already up. */
  async sizeIfPresent(key: string): Promise<number | null> {
    try {
      const out = (await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }))) as {
        ContentLength?: number;
      };
      return out.ContentLength ?? 0;
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  async remove(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
    const parts = await this.listParts(key);
    if (parts.length > 0) {
      await this.client.send(
        new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: { Objects: parts.map((part) => ({ Key: part.key })) },
        }),
      );
    }
  }

  async startPieces(): Promise<void> {
    // Nothing to create: the first piece creates the folder.
  }

  async appendPiece(key: string, offset: number, bytes: Buffer): Promise<number> {
    const parts = await this.listParts(key);
    const size = parts.reduce((sum, part) => sum + part.size, 0);
    if (size !== offset) {
      throw new ConflictError('PIECE_OUT_OF_ORDER', `Expected the piece starting at byte ${size}.`);
    }
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: partKey(key, parts.length), Body: bytes }),
    );
    return size + bytes.length;
  }

  async sizeOf(key: string): Promise<number> {
    return (await this.listParts(key)).reduce((sum, part) => sum + part.size, 0);
  }

  async headOfPieces(key: string, length: number): Promise<Buffer> {
    const file = await this.get(partKey(key, 0), { start: 0, end: length - 1 });
    return (await readWhole(file?.stream, this.silentMs)).subarray(0, length);
  }

  async readPieces(key: string, start: number, length: number): Promise<Buffer> {
    const chunks: Buffer[] = [];
    for (const part of await this.partsAround(key, start, length)) {
      const from = Math.max(start, part.start) - part.start;
      const to = Math.min(start + length, part.start + part.size) - part.start;
      const file = await this.get(part.key, { start: from, end: to - 1 });
      chunks.push(await readWhole(file?.stream, this.silentMs));
    }
    return Buffer.concat(chunks).subarray(0, length);
  }

  /** Each piece the change touches is fetched (3MB at most), changed and put back. */
  async patchPieces(key: string, offset: number, bytes: Buffer): Promise<void> {
    const parts = await this.partsAround(key, offset, bytes.length);
    const covered = parts.reduce((sum, part) => sum + part.size, 0);
    const first = parts[0];
    if (offset < 0 || !first || offset + bytes.length > first.start + covered) {
      throw new ConflictError('PATCH_OUT_OF_RANGE', 'That change runs past the end of the file.');
    }
    for (const part of parts) {
      const file = await this.get(part.key);
      const body = await readWhole(file?.stream, this.silentMs);
      const from = Math.max(offset, part.start);
      const to = Math.min(offset + bytes.length, part.start + part.size);
      bytes.copy(body, from - part.start, from - offset, to - offset);
      await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: part.key, Body: body }));
    }
  }

  async replace(key: string, bytes: Buffer, contentType: string): Promise<void> {
    await this.put(key, bytes, contentType);
  }

  /** The pieces overlapping `start` to `start + length`, with where each begins in the whole. */
  private async partsAround(key: string, start: number, length: number) {
    let at = 0;
    const placed = (await this.listParts(key)).map((part) => {
      const placedPart = { ...part, start: at };
      at += part.size;
      return placedPart;
    });
    return placed.filter((part) => part.start < start + length && part.start + part.size > start);
  }

  async finishPieces(
    key: string,
    next: string,
    contentType: string,
    keepPieces: boolean,
  ): Promise<void> {
    const parts = await this.listParts(key);
    const chunks: Buffer[] = [];
    for (const part of parts) {
      const out = (await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: part.key }),
      )) as {
        Body?: Readable;
      };
      chunks.push(await readWhole(out.Body, this.silentMs));
    }
    await this.put(next, Buffer.concat(chunks), contentType);
    if (!keepPieces) await this.remove(key);
  }

  /** The pieces of an upload, in order. One page is enough: 50MB is seventeen pieces. */
  private async listParts(key: string): Promise<Array<{ key: string; size: number }>> {
    const out = (await this.client.send(
      new ListObjectsV2Command({ Bucket: this.bucket, Prefix: partsPrefix(key) }),
    )) as { Contents?: Array<{ Key?: string; Size?: number }> };
    return (out.Contents ?? [])
      .flatMap((item) => (item.Key ? [{ key: item.Key, size: item.Size ?? 0 }] : []))
      .sort((a, b) => a.key.localeCompare(b.key));
  }
}
