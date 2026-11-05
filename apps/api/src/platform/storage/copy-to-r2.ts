import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { R2Blobs, r2Settings } from './r2-blobs.js';
import { contentTypeOf, isFileKey } from './storage.service.js';

/**
 * Copies every stored file from the volume into the R2 bucket, under the
 * same key, so the database's references keep working after the switch.
 *
 * Run on the server where the volume is mounted, once before setting
 * FILE_STORAGE=r2 and once after, to catch files uploaded in between:
 *
 *   node dist/src/platform/storage/copy-to-r2.js            copy
 *   node dist/src/platform/storage/copy-to-r2.js --dry-run  count only
 *
 * Safe to run again: a file already in the bucket at the same size is skipped.
 * Never deletes anything, on either side.
 */

export interface CopyReport {
  copied: string[];
  alreadyThere: number;
  /** Files that are not stored files: stray names, or uploads still arriving. */
  skipped: string[];
  failed: Array<{ key: string; reason: string }>;
}

type Bucket = Pick<R2Blobs, 'put' | 'sizeIfPresent'>;

/** Every file under `root`, as a key with forward slashes. */
async function* filesUnder(root: string, dir = root): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* filesUnder(root, full);
    else if (entry.isFile()) yield path.relative(root, full).split(path.sep).join('/');
  }
}

export async function copyToR2(
  root: string,
  bucket: Bucket,
  isDryRun = false,
): Promise<CopyReport> {
  const report: CopyReport = { copied: [], alreadyThere: 0, skipped: [], failed: [] };

  for await (const key of filesUnder(root)) {
    // An unfinished upload on disk is one growing file; in R2 it is pieces.
    // It cannot be carried across, and its owner can send it again.
    if (!isFileKey(key) || key.startsWith('uploads/')) {
      report.skipped.push(key);
      continue;
    }
    try {
      const { size } = await stat(path.join(root, key));
      if ((await bucket.sizeIfPresent(key)) === size) {
        report.alreadyThere += 1;
        continue;
      }
      // ponytail: one file in memory at a time; files are at most 50MB.
      if (!isDryRun)
        await bucket.put(key, await readFile(path.join(root, key)), contentTypeOf(key) as string);
      report.copied.push(key);
    } catch (error) {
      report.failed.push({ key, reason: error instanceof Error ? error.message : String(error) });
    }
  }

  return report;
}

async function main() {
  const root = process.env.STORAGE_ROOT?.trim();
  const settings = r2Settings(process.env);
  if (!root) throw new Error('STORAGE_ROOT is not set: run this where the volume is mounted');
  if (!settings) throw new Error('The four R2_* settings are not set');

  const isDryRun = process.argv.includes('--dry-run');
  const report = await copyToR2(root, new R2Blobs(settings), isDryRun);

  process.stdout.write(
    [
      `${isDryRun ? 'Would copy' : 'Copied'}: ${report.copied.length}`,
      `Already in the bucket: ${report.alreadyThere}`,
      `Skipped: ${report.skipped.length}${report.skipped.length ? ` (${report.skipped.slice(0, 5).join(', ')}${report.skipped.length > 5 ? ', …' : ''})` : ''}`,
      `Failed: ${report.failed.length}`,
      ...report.failed.map((failure) => `  ${failure.key}: ${failure.reason}`),
    ].join('\n') + '\n',
  );
  if (report.failed.length > 0) process.exitCode = 1;
}

// Only when run directly, not when a test imports copyToR2.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
