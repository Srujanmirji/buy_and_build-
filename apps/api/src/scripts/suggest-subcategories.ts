/**
 * Suggests a sub-category for every product that has none, from the words in
 * its name ("Polycab 1.5 sq mm FR Wire" is Wires & Cables), and for every
 * product in one, its type (Copper Wires), for the team to approve in the
 * admin's "Sort into sub-categories" tab. A newly placed product gets its type
 * on the next run. Kitchen & Bath and Hardware products
 * may be suggested a move to the category GoBuildMart files them under.
 *
 * Changes no product. Without --commit it only prints what it would suggest:
 *
 *   node dist/src/scripts/suggest-subcategories.js            # look first
 *   node dist/src/scripts/suggest-subcategories.js --commit   # then record
 *
 * Safe to run again: a product with a suggestion waiting is skipped, and one
 * the team dismissed is never suggested again. The rules are in
 * modules/catalogue/subcategory-rules.ts and type-rules.ts.
 */
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { CatalogueRepository } from '../modules/catalogue/catalogue.repository.js';
import { CatalogueService } from '../modules/catalogue/catalogue.service.js';

export async function suggestSubcategories(db: NodePgDatabase, { commit }: { commit: boolean }) {
  return new CatalogueService(new CatalogueRepository(db)).findSubcategorySuggestions({ commit });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // Imported here, not at the top, so tests can use the function without a
  // DATABASE_URL.
  const commit = process.argv.includes('--commit');
  const { database, databasePool } = await import('../platform/database/database.js');
  suggestSubcategories(database, { commit })
    .then(({ products, suggestions, added }) => {
      const tally = new Map<string, number>();
      for (const suggestion of suggestions) {
        const key = `${suggestion.category} / ${suggestion.subcategory}`;
        tally.set(key, (tally.get(key) ?? 0) + 1);
      }
      for (const [key, total] of [...tally].sort()) process.stdout.write(`${key}: ${total}\n`);
      process.stdout.write(
        commit
          ? `\n${suggestions.length} of ${products} products matched; ${added} new, recorded for review in the admin.\n`
          : `\n${suggestions.length} of ${products} products matched. Nothing recorded: run again with --commit.\n`,
      );
    })
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    })
    .finally(() => void databasePool.end());
}
