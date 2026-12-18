import { pathToFileURL } from 'node:url';

import pg from 'pg';

import { R2Blobs, r2Settings } from './r2-blobs.js';
import { StorageService } from './storage.service.js';
import { stripMediaLocation } from './strip-media-location.js';

/**
 * Blanks the filming location in listing videos and voice-overs published
 * before uploads were stripped (©xyz, loci, Apple's location key, ID3 tags).
 *
 *   tsx src/platform/storage/backfill-media-location.ts --dry-run   count only
 *   tsx src/platform/storage/backfill-media-location.ts             rewrite
 *
 * Safe to run again: a file the stripper no longer changes is left alone.
 * Blanking never changes a file's size, so the rows stay right. Cached copies
 * (Cache-Control: public) are not purged by this.
 */

export interface MediaRestripReport {
  changed: string[];
  unchanged: number;
  failed: Array<{ key: string; reason: string }>;
}

type Storage = Pick<StorageService, 'read' | 'replace'>;

export async function restripMedia(keys: string[], storage: Storage, isDryRun: boolean): Promise<MediaRestripReport> {
  const report: MediaRestripReport = { changed: [], unchanged: 0, failed: [] };

  for (const key of keys) {
    try {
      // shortcut: a whole file in memory (50MB at most); a published file on R2 can only be replaced whole anyway.
      const file = await storage.read(key);
      const chunks: Buffer[] = [];
      for await (const chunk of file.stream) chunks.push(chunk as Buffer);
      const original = Buffer.concat(chunks);
      const clean = Buffer.from(original);

      await stripMediaLocation(
        {
          size: clean.length,
          read: async (start, length) => Buffer.from(clean.subarray(start, start + length)),
          write: async (offset, bytes) => {
            bytes.copy(clean, offset, 0, Math.max(0, Math.min(bytes.length, clean.length - offset)));
          },
        },
        file.contentType,
      );
      if (clean.equals(original)) {
        report.unchanged += 1;
        continue;
      }
      if (!isDryRun) await storage.replace(key, clean);
      report.changed.push(key);
    } catch (error) {
      report.failed.push({ key, reason: error instanceof Error ? error.message : String(error) });
    }
  }
  return report;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error('DATABASE_URL is not set');
  const settings = process.env.FILE_STORAGE?.trim() === 'r2' ? r2Settings(process.env) : null;
  const root = process.env.STORAGE_ROOT?.trim();
  if (!settings && !root) throw new Error('Set FILE_STORAGE=r2 with the four R2_* settings, or STORAGE_ROOT');

  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  try {
    // An empty url is an upload still in pieces: complete() strips those.
    const { rows } = await pool.query<{ storage_key: string }>(
      `select storage_key from estate.listing_media
        where kind in ('video', 'voice_over') and storage_key is not null and url <> ''`,
    );

    const isDryRun = process.argv.includes('--dry-run');
    const storage = new StorageService(settings ? new R2Blobs(settings) : (root as string));
    const report = await restripMedia(
      rows.map((row) => row.storage_key),
      storage,
      isDryRun,
    );

    process.stdout.write(
      [
        `Videos and voice-overs: ${rows.length}`,
        `${isDryRun ? 'Would strip' : 'Stripped'}: ${report.changed.length}`,
        `Already clean: ${report.unchanged}`,
        `Failed: ${report.failed.length}`,
        ...report.failed.map((failure) => `  ${failure.key}: ${failure.reason}`),
      ].join('\n') + '\n',
    );
    if (report.failed.length > 0) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

// Only when run directly, not when a test imports restripMedia.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
