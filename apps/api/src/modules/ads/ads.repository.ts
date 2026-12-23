import { and, desc, eq, gt, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { namesCovering } from '../geo/city-names.js';
import { type AdPlacement, type AdRow, ads } from './ads.schema.js';

export type NewAd = Pick<
  AdRow,
  | 'placement'
  | 'advertiserName'
  | 'headline'
  | 'ctaLabel'
  | 'targetUrl'
  | 'city'
  | 'startsAt'
  | 'endsAt'
> & { createdBy: string };

export type AdChanges = Partial<Omit<NewAd, 'createdBy'> & Pick<AdRow, 'isActive' | 'imageKey'>>;

export class AdsRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * The one ad live in a placement at `now`. A single indexed query, whatever
   * the page: an ad aimed at this city beats one aimed at its district or an
   * old name of it, which beats one aimed everywhere, then the newest start wins.
   */
  async findLive(placement: AdPlacement, city: string | null, now: Date): Promise<AdRow | null> {
    const cityMatch =
      city === null
        ? isNull(ads.city)
        : or(isNull(ads.city), inArray(sql`lower(${ads.city})`, namesCovering(city)));
    const [row] = await this.database
      .select()
      .from(ads)
      .where(
        and(
          eq(ads.placement, placement),
          eq(ads.isActive, true),
          isNotNull(ads.imageKey),
          lte(ads.startsAt, now),
          gt(ads.endsAt, now),
          cityMatch,
        ),
      )
      .orderBy(
        sql`${ads.city} IS NULL`,
        sql`lower(${ads.city}) = lower(${city}::text) DESC`,
        desc(ads.startsAt),
      )
      .limit(1);
    return row ?? null;
  }

  async findById(id: string): Promise<AdRow | null> {
    const [row] = await this.database.select().from(ads).where(eq(ads.id, id));
    return row ?? null;
  }

  async list(): Promise<AdRow[]> {
    return this.database.select().from(ads).orderBy(desc(ads.createdAt));
  }

  async create(ad: NewAd): Promise<AdRow> {
    const [row] = await this.database.insert(ads).values(ad).returning();
    return row as AdRow;
  }

  async update(id: string, changes: AdChanges): Promise<AdRow | null> {
    const [row] = await this.database
      .update(ads)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(ads.id, id))
      .returning();
    return row ?? null;
  }

  async remove(id: string): Promise<AdRow | null> {
    const [row] = await this.database.delete(ads).where(eq(ads.id, id)).returning();
    return row ?? null;
  }

  /** One UPDATE, so concurrent counts never lose each other. Unknown ids change nothing. */
  async countImpression(id: string): Promise<void> {
    await this.database
      .update(ads)
      .set({ impressions: sql`${ads.impressions} + 1` })
      .where(eq(ads.id, id));
  }

  /** Counts the click and returns where it goes, in one statement. */
  async countClick(id: string): Promise<string | null> {
    const [row] = await this.database
      .update(ads)
      .set({ clicks: sql`${ads.clicks} + 1` })
      .where(eq(ads.id, id))
      .returning({ targetUrl: ads.targetUrl });
    return row?.targetUrl ?? null;
  }
}
