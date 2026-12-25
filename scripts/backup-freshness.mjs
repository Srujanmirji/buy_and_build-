/**
 * Fails when the newest database backup is too old, or there is none.
 *
 *   aws s3 ls "s3://$BUCKET/postgres/" | node scripts/backup-freshness.mjs <max-hours>
 *
 * The age comes from the UTC time in the file's name, which is when its dump
 * started. On success the newest file's name is the only thing on stdout.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// `.gpg` when db-backup.yml has a public key to encrypt with.
const BACKUP_NAME = /railway-(\d{4}-\d{2}-\d{2})T(\d{2})(\d{2})Z\.sql\.gz(\.gpg)?$/;
const HOUR_MS = 3_600_000;

/** The newest backup in an `aws s3 ls` listing, or null when it holds none. */
export function newestBackup(listing) {
  const newest = listing
    .split(/\s+/)
    .filter((word) => BACKUP_NAME.test(word))
    .sort()
    .at(-1);
  if (!newest) return null;

  const [, day, hour, minute] = BACKUP_NAME.exec(newest);
  return { name: newest, takenAt: new Date(`${day}T${hour}:${minute}:00Z`) };
}

function main(maxHours) {
  if (!(maxHours > 0)) throw new Error('Usage: backup-freshness.mjs <max-hours> < listing');

  const newest = newestBackup(readFileSync(0, 'utf8'));
  if (!newest) {
    process.stderr.write('::error::No backup was found in the bucket.\n');
    process.exitCode = 1;
    return;
  }

  const age = Math.floor((Date.now() - newest.takenAt.getTime()) / HOUR_MS);
  process.stderr.write(`Newest backup: ${newest.name}, ${age} hours old\n`);
  if (age >= maxHours) {
    process.stderr.write(`::error::The newest backup is ${age} hours old.\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`${newest.name}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(Number(process.argv[2]));
