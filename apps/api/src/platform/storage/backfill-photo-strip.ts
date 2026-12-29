import { pathToFileURL } from 'node:url';

import pg from 'pg';

import { AppError } from '../http/app-error.js';
import { R2Blobs, r2Settings } from './r2-blobs.js';
import { StorageService } from './storage.service.js';
import { stripImageMetadata } from './strip-metadata.js';

/**
 * Runs today's stripper over pictures already stored: listing photos, floor
 * plans, and the pictures customers add to a service request.
 *
 *   tsx src/platform/storage/backfill-photo-strip.ts --dry-run   count only
 *   tsx src/platform/storage/backfill-photo-strip.ts             rewrite
 *
 * Safe to run again: a file the stripper no longer changes is left alone.
 * Rewrites an original under its own key and keeps no copy, so count first. A
 * listing photo's row gets its new size_bytes; its smaller copies were
 * re-encoded and are clean already. Cached copies of an original
 * (Cache-Control: public) are not purged by this.
 */

export interface RestripReport {
  changed: Array<{ key: string; sizeBytes: number }>;
  unchanged: number;
  /** Stored, but not a picture the stripper can walk: left as it is, to look at by hand. */
  unreadable: string[];
  failed: Array<{ key: string; reason: string }>;
}

type Storage = Pick<StorageService, 'read' | 'replace'>;

/** Every stored picture the stripper is for. PDFs are kept as sent. */
export const STORED_PICTURES = `
  select storage_key from estate.listing_media
   where kind in ('photo', 'floor_plan') and storage_key is not null
  union all
  select storage_key from trades.service_attachments
   where storage_key not like '%.pdf'`;

export async function restripPhotos(keys: string[], storage: Storage, isDryRun: boolean): Promise<RestripReport> {
  const report: RestripReport = { changed: [], unchanged: 0, unreadable: [], failed: [] };

  for (const key of keys) {
    try {
      const original = await storage.read(key);
      const chunks: Buffer[] = [];
      for await (const chunk of original.stream) chunks.push(chunk as Buffer);
      const bytes = Buffer.concat(chunks);

      const clean = stripImageMetadata(bytes, original.contentType);
      if (clean.equals(bytes)) {
        report.unchanged += 1;
        continue;
      }
      if (!isDryRun) await storage.replace(key, clean);
      report.changed.push({ key, sizeBytes: clean.length });
    } catch (error) {
      if (error instanceof AppError && error.code === 'IMAGE_UNREADABLE') {
        report.unreadable.push(key);
      } else {
        report.failed.push({ key, reason: error instanceof Error ? error.message : String(error) });
      }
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
    const { rows } = await pool.query<{ storage_key: string }>(STORED_PICTURES);

    const isDryRun = process.argv.includes('--dry-run');
    const storage = new StorageService(settings ? new R2Blobs(settings) : (root as string));
    const report = await restripPhotos(
      rows.map((row) => row.storage_key),
      storage,
      isDryRun,
    );
    if (!isDryRun) {
      for (const file of report.changed) {
        await pool.query('update estate.listing_media set size_bytes = $2 where storage_key = $1', [
          file.key,
          file.sizeBytes,
        ]);
      }
    }

    process.stdout.write(
      [
        `Pictures: ${rows.length}`,
        `${isDryRun ? 'Would strip' : 'Stripped'}: ${report.changed.length}`,
        `Already clean: ${report.unchanged}`,
        `Unreadable (left as they are): ${report.unreadable.length}`,
        ...report.unreadable.map((key) => `  ${key}`),
        `Failed: ${report.failed.length}`,
        ...report.failed.map((failure) => `  ${failure.key}: ${failure.reason}`),
      ].join('\n') + '\n',
    );
    if (report.failed.length > 0) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

// Only when run directly, not when a test imports restripPhotos.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
