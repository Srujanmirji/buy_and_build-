import { pathToFileURL } from 'node:url';

import pg from 'pg';

import { AppError } from '../http/app-error.js';
import { PHOTO_WIDTHS, makePhotoSizes } from './photo-sizes.js';
import { R2Blobs, r2Settings } from './r2-blobs.js';
import { StorageService } from './storage.service.js';

/**
 * Makes the smaller WebP copies for listing, project and portfolio pictures
 * uploaded before copies existed. Until it reaches a picture, it is served whole.
 *
 *   tsx src/platform/storage/backfill-photo-sizes.ts --dry-run   count only
 *   tsx src/platform/storage/backfill-photo-sizes.ts             make copies
 *
 * Safe to run again: a photo whose copies are all there is skipped. Writes
 * only the copies; never changes or deletes an original or a row.
 */

export interface BackfillReport {
  made: string[];
  alreadyDone: number;
  /** Stored, but not a picture an image library can decode: served whole. */
  unreadable: string[];
  failed: Array<{ key: string; reason: string }>;
}

type Storage = Pick<StorageService, 'read' | 'readSized' | 'saveSized'>;

/** Every stored picture that is asked for at a width. A portfolio link to another site is not ours to copy. */
export const SIZED_PICTURES = `
  select storage_key from estate.listing_media where kind = 'photo' and storage_key is not null
  union all
  select storage_key from estate.project_media
  union all
  select 'professional_portfolio/' || split_part(image_url, '/image/', 2) from trades.professional_portfolio
   where image_url like '/v1/services/portfolio/%/image/%'`;

export async function backfillPhotoSizes(
  keys: string[],
  storage: Storage,
  isDryRun: boolean,
): Promise<BackfillReport> {
  const report: BackfillReport = { made: [], alreadyDone: 0, unreadable: [], failed: [] };

  for (const key of keys) {
    try {
      const existing = await Promise.all(PHOTO_WIDTHS.map((width) => storage.readSized(key, width)));
      for (const copy of existing) copy?.stream.destroy();
      if (existing.every((copy) => copy !== null)) {
        report.alreadyDone += 1;
        continue;
      }

      const original = await storage.read(key);
      const chunks: Buffer[] = [];
      for await (const chunk of original.stream) chunks.push(chunk as Buffer);

      const sizes = await makePhotoSizes(Buffer.concat(chunks));
      if (!isDryRun) {
        await Promise.all(sizes.map((size) => storage.saveSized(key, size.width, size.bytes)));
      }
      report.made.push(key);
    } catch (error) {
      if (error instanceof AppError && error.code === 'PHOTO_UNREADABLE') {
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
  const { rows } = await pool.query<{ storage_key: string }>(SIZED_PICTURES);
  await pool.end();

  const isDryRun = process.argv.includes('--dry-run');
  const storage = new StorageService(settings ? new R2Blobs(settings) : (root as string));
  const report = await backfillPhotoSizes(
    rows.map((row) => row.storage_key),
    storage,
    isDryRun,
  );

  process.stdout.write(
    [
      `Photos: ${rows.length}`,
      `${isDryRun ? 'Would make copies for' : 'Made copies for'}: ${report.made.length}`,
      `Already done: ${report.alreadyDone}`,
      `Unreadable (served whole): ${report.unreadable.length}`,
      `Failed: ${report.failed.length}`,
      ...report.failed.map((failure) => `  ${failure.key}: ${failure.reason}`),
    ].join('\n') + '\n',
  );
  if (report.failed.length > 0) process.exitCode = 1;
}

// Only when run directly, not when a test imports backfillPhotoSizes.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
