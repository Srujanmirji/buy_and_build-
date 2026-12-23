/**
 * Erases accounts again after a database restore brought them back.
 * See docs/engineering/runbooks/restore.md, step 6.
 *
 *   node dist/src/scripts/re-erase-accounts.js <file of user ids, one per line>
 *
 * Run with the restored database as DATABASE_URL, before the API takes traffic,
 * and after migrating it: erasure needs today's schema (migration 0077 at least).
 * It erases exactly what account deletion erases (account-deletion-modules.ts).
 * Files are not removed here: the original deletion already removed identity
 * documents and service request attachments, and since late December 2026 photos,
 * video and property papers too. Their keys are printed for checking instead;
 * delete by hand any that an earlier deletion left behind.
 */
import { readFileSync } from 'node:fs';

import { accountDeletionModules } from '../account-deletion-modules.js';
import { AccountDeletionService } from '../modules/identity/account-deletion.service.js';
import { IdentityRepository } from '../modules/identity/identity.repository.js';
import { database, databasePool } from '../platform/database/database.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseUserIds(text: string): string[] {
  const ids = text
    .split(/\s+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const bad = ids.filter((id) => !UUID.test(id));
  if (bad.length > 0) throw new Error(`Not user ids: ${bad.join(', ')}`);
  return [...new Set(ids)];
}

async function main(path: string | undefined): Promise<void> {
  if (!path) throw new Error('Usage: re-erase-accounts <file of user ids, one per line>');
  const ids = parseUserIds(readFileSync(path, 'utf8'));
  const unused = () => Promise.reject(new Error('not used when re-erasing'));
  const deletion = new AccountDeletionService(
    { requireUser: unused, verifyFreshOtp: unused },
    new IdentityRepository(database),
    accountDeletionModules(
      database,
      {
        removeFile: () => Promise.reject(new Error('left for checking')),
        onFileRemovalFailed: (key) => process.stdout.write(`check file: ${key}\n`),
      },
      // The other side was told when the account was first deleted.
      { record: async () => null },
    ),
  );

  let erased = 0;
  for (const id of ids) {
    const done = await deletion.eraseRestored(id);
    if (done) erased += 1;
    process.stdout.write(`${id} ${done ? 'erased' : 'already erased or not found'}\n`);
  }
  process.stdout.write(`${erased} of ${ids.length} accounts erased\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv[2])
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    })
    .finally(() => void databasePool.end());
}
