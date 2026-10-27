import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * A module reaches another only through its service. Importing another
 * module's schema or repository lets it read and write tables it does not own,
 * which is how estate ended up writing referral's ledger directly.
 *
 * Two kinds of import are fine and not checked:
 * - a `*.schema.ts` importing another schema: that is a foreign key, and
 *   Drizzle's `references()` needs the table to declare one.
 * - `import type`: injecting `Pick<AuditRepository, 'record'>` or the
 *   notifications `Executor` cannot touch a table at runtime.
 *
 * The imports below were already here when this check landed. They are allowed
 * so the check passes today, and listed so the debt stays visible: fixing one
 * means deleting its line, and a line that no longer matches fails the test,
 * so this list can only shrink.
 */
const ALLOWED = new Set([
  // admin reads everything for the console; it wants read models of its own.
  'admin/admin.repository.ts -> estate/estate.schema.js',
  'admin/admin.repository.ts -> identity/identity.schema.js',
  'admin/admin.repository.ts -> orders/orders.schema.js',
  'admin/admin.repository.ts -> referral/referral.schema.js',
  'admin/admin.repository.ts -> reveals/reveals.schema.js',
  'admin/admin.repository.ts -> trades/trades.schema.js',
  'admin/audit.repository.ts -> identity/identity.schema.js',
  'delivery/delivery.repository.ts -> identity/identity.schema.js',
  'delivery/delivery.repository.ts -> orders/orders.repository.js',
  'delivery/delivery.repository.ts -> orders/orders.schema.js',
  // Materials is one cluster: these are query joins, and unpicking them
  // carelessly turns one query into one per row.
  'orders/orders.repository.ts -> catalogue/catalogue.schema.js',
  'orders/orders.repository.ts -> identity/identity.schema.js',
  'orders/orders.repository.ts -> payouts/payouts.schema.js',
  'payouts/payouts.repository.ts -> identity/identity.schema.js',
  'payouts/payouts.repository.ts -> orders/orders.schema.js',
  'premium/premium.repository.ts -> identity/identity.schema.js',
  'referral/agent-applications.repository.ts -> identity/identity.schema.js',
  'reveals/reveals.repository.ts -> estate/estate.schema.js',
  'reveals/reveals.repository.ts -> identity/identity.schema.js',
  'reveals/reveals.repository.ts -> trades/trades.schema.js',
  'seller/seller.repository.ts -> catalogue/catalogue.schema.js',
  'seller/seller.repository.ts -> identity/identity.schema.js',
  'support/support.repository.ts -> identity/identity.schema.js',
]);

const MODULES_DIR = dirname(fileURLToPath(import.meta.url));
const OWNED_BY_MODULE = /\.(schema|repository)\.js$/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    const isChecked =
      entry.name.endsWith('.ts') &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.schema.ts');
    return isChecked ? [path] : [];
  });
}

/** The module a path sits in: the first folder under src/modules. */
function moduleOf(path: string): string | undefined {
  const [first, ...rest] = relative(MODULES_DIR, path).split('/');
  return rest.length && first !== '..' ? first : undefined;
}

/** "importer.ts -> imported.js", both relative to src/modules. */
function crossModuleImports(): string[] {
  return sourceFiles(MODULES_DIR).flatMap((file) => {
    const source = readFileSync(file, 'utf8');
    // One match per import statement, multi-line ones included; group 1 is set for `import type`.
    return [...source.matchAll(/^import\s+(type\s)?[^;]*?from\s+'(\.[^']+)'/gms)]
      .filter((match) => !match[1])
      .map((match) => resolve(dirname(file), match[2]))
      .filter((target) => OWNED_BY_MODULE.test(target))
      .filter((target) => moduleOf(target) && moduleOf(target) !== moduleOf(file))
      .map((target) => `${relative(MODULES_DIR, file)} -> ${relative(MODULES_DIR, target)}`);
  });
}

test('no module imports another module’s schema or repository', () => {
  const unexpected = crossModuleImports().filter((edge) => !ALLOWED.has(edge));

  assert.deepEqual(
    unexpected,
    [],
    'Go through the other module’s service instead. If you must, add the line to ALLOWED and say why.',
  );
});

test('every allowed import still exists, so the list only shrinks', () => {
  const found = new Set(crossModuleImports());
  const stale = [...ALLOWED].filter((edge) => !found.has(edge));

  assert.deepEqual(stale, [], 'This import was removed — delete its line from ALLOWED.');
});
