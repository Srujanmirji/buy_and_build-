import { and, asc, desc, eq, isNull, lt, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { Executor } from '../../notifications/notifications.repository.js';
import { savedSearches } from '../estate.schema.js';

export class SavedSearchesRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async listForUser(userId: string) {
    return this.database
      .select({
        id: savedSearches.id,
        label: savedSearches.label,
        url: savedSearches.url,
        createdAt: savedSearches.createdAt,
      })
      .from(savedSearches)
      .where(eq(savedSearches.userId, userId))
      .orderBy(desc(savedSearches.createdAt));
  }

  /**
   * Saving the same search twice keeps the first; it is not an error. Returns
   * null, saving nothing, when the user already has `max` searches and this is
   * a new one: counted
   * and inserted under their lock, so two saves at once cannot both slip under.
   */
  async add(input: { userId: string; label: string; url: string; apiQuery: Record<string, string> }, max: number) {
    return this.database.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`saved-searches:${input.userId}`}, 0))`);
      const [saved] = await tx
        .select({
          n: sql<number>`count(*)::int`,
          same: sql<number>`count(*) filter (where ${savedSearches.url} = ${input.url})::int`,
        })
        .from(savedSearches)
        .where(eq(savedSearches.userId, input.userId));
      // Re-saving a search already kept only renames it, adding no row, so the cap does not apply.
      if (!saved?.same && (saved?.n ?? 0) >= max) return null;
      const [row] = await tx
        .insert(savedSearches)
        .values(input)
        .onConflictDoUpdate({
          target: [savedSearches.userId, savedSearches.url],
          set: { label: input.label },
        })
        .returning({
          id: savedSearches.id,
          label: savedSearches.label,
          url: savedSearches.url,
          createdAt: savedSearches.createdAt,
        });
      return row ?? null;
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.database.delete(savedSearches).where(and(eq(savedSearches.id, id), eq(savedSearches.userId, userId)));
  }

  /** Searches due a look: never alerted, or last alerted before `before`. Oldest alert first. */
  async due(before: Date, limit: number) {
    return this.database
      .select({
        id: savedSearches.id,
        userId: savedSearches.userId,
        label: savedSearches.label,
        apiQuery: savedSearches.apiQuery,
        newSince: savedSearches.newSince,
      })
      .from(savedSearches)
      .where(or(isNull(savedSearches.lastNotifiedAt), lt(savedSearches.lastNotifiedAt, before)))
      .orderBy(asc(savedSearches.lastCheckedAt))
      .limit(limit);
  }

  /** The job looked and found nothing to say; it goes to the back of the line. */
  async touchChecked(id: string, now: Date): Promise<void> {
    await this.database.update(savedSearches).set({ lastCheckedAt: now }).where(eq(savedSearches.id, id));
  }

  /**
   * Records that an alert is going out, and runs it, in one transaction. The
   * update only matches a search still due, so two API instances racing on the
   * same search cannot both alert; false means someone else got there first.
   */
  async markNotified(
    id: string,
    before: Date,
    now: Date,
    send: (tx: Executor) => Promise<void>,
  ): Promise<boolean> {
    return this.database.transaction(async (tx) => {
      const claimed = await tx
        .update(savedSearches)
        .set({ lastNotifiedAt: now, lastCheckedAt: now, newSince: now })
        .where(
          and(
            eq(savedSearches.id, id),
            or(isNull(savedSearches.lastNotifiedAt), lt(savedSearches.lastNotifiedAt, before)),
          ),
        )
        .returning({ id: savedSearches.id });
      if (claimed.length === 0) return false;
      await send(tx as unknown as Executor);
      return true;
    });
  }
}
