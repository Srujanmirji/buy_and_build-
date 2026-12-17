/**
 * Finds products in the catalogue that look like sizes or grades of one
 * product ("Panther 10mm", "Panther 12mm", "Panther 16mm") and puts them up
 * for the team to approve in the admin's Product options tab.
 *
 * Changes no product. Without --commit it only prints what it would suggest:
 *
 *   node dist/src/scripts/suggest-product-groups.js            # look first
 *   node dist/src/scripts/suggest-product-groups.js --commit   # then record
 *
 * Safe to run again: products already an option of something, or waiting in a
 * suggestion, are skipped, and a suggestion the team dismissed is never made
 * again. The rules are in modules/catalogue/group-suggestions.ts.
 */
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { CatalogueRepository } from '../modules/catalogue/catalogue.repository.js';
import { CatalogueService } from '../modules/catalogue/catalogue.service.js';

export async function suggestProductGroups(db: NodePgDatabase, { commit }: { commit: boolean }) {
  return new CatalogueService(new CatalogueRepository(db)).findGroupSuggestions({ commit });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // Imported here, not at the top, so tests can use the function without a
  // DATABASE_URL.
  const commit = process.argv.includes('--commit');
  const { database, databasePool } = await import('../platform/database/database.js');
  suggestProductGroups(database, { commit })
    .then(({ suggestions, added }) => {
      for (const suggestion of suggestions) {
        const values = suggestion.options.map((option) => Object.values(option.values).join(' / ')).join(' | ');
        process.stdout.write(`[${suggestion.category}] ${suggestion.name} · ${suggestion.optionNames.join(', ')}: ${values}\n`);
      }
      const products = suggestions.reduce((sum, suggestion) => sum + suggestion.options.length, 0);
      process.stdout.write(
        commit
          ? `\n${suggestions.length} found (${products} products); ${added} new, recorded for review in the admin.\n`
          : `\n${suggestions.length} found (${products} products). Nothing recorded: run again with --commit.\n`,
      );
    })
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    })
    .finally(() => void databasePool.end());
}
