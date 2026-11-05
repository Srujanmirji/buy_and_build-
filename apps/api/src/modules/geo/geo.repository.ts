import { and, asc, eq, ilike, isNotNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { deliveryRates, pincodes } from './geo.schema.js';

/**
 * Reads over the 19,586 pincodes loaded from the India Post dataset.
 *
 * The table has been in the database since the schema landed and nothing could
 * reach it — the app instead offered a hard-coded list of four cities, which is
 * why someone in Belagavi or Mysuru had nowhere to put their location.
 */
const SELECT_PLACE = {
  pincode: pincodes.pincode,
  district: pincodes.district,
  state: pincodes.state,
  latitude: pincodes.latitude,
  longitude: pincodes.longitude,
  isDeliverable: pincodes.isDeliverable,
};

export interface DeliveryRateRow {
  pincode: string;
  baseFeePaise: bigint;
  freeAbovePaise: bigint | null;
  isServiceable: boolean;
}

export class GeoRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async findByPincode(pincode: string) {
    const [row] = await this.database
      .select({ ...SELECT_PLACE, localities: pincodes.localities })
      .from(pincodes)
      .where(eq(pincodes.pincode, pincode))
      .limit(1);

    return row ?? null;
  }

  /**
   * The named areas of one district, nearest first when a point is given.
   *
   * Each pincode carries the India Post areas it covers; an area named by
   * several pincodes takes its nearest one. Distance is the same squared,
   * longitude-scaled measure findNearest uses — enough to rank neighbours.
   */
  async listAreas(district: string, near?: { latitude: number; longitude: number }) {
    const distance = near
      ? sql`min(power(${pincodes.latitude} - ${near.latitude}, 2) + power((${pincodes.longitude} - ${near.longitude}) * cos(radians(${near.latitude})), 2))`
      : sql`null::double precision`;
    const result = await this.database.execute<{ area: string }>(sql`
      select area
      from ${pincodes} cross join lateral unnest(${pincodes.localities}) as area
      where ${pincodes.district} ilike ${district}
      group by area
      order by ${distance} asc nulls last, area asc
      limit 200
    `);
    return result.rows.map((row) => row.area);
  }

  /**
   * Type-ahead over district names.
   *
   * Grouped by district rather than returning every pincode in it: Bengaluru
   * alone has hundreds, and a dropdown that lists them all is not a dropdown.
   * The lowest pincode in the district stands in as its identifier.
   */
  async searchDistricts(query: string, limit = 8) {
    return this.database
      .select({
        district: pincodes.district,
        state: pincodes.state,
        pincode: sql<string>`min(${pincodes.pincode})`,
        latitude: sql<number | null>`avg(${pincodes.latitude})`,
        longitude: sql<number | null>`avg(${pincodes.longitude})`,
      })
      .from(pincodes)
      .where(ilike(pincodes.district, `${query}%`))
      .groupBy(pincodes.district, pincodes.state)
      .orderBy(asc(pincodes.district))
      .limit(limit);
  }

  /**
   * The pincode nearest a coordinate, for "use my location".
   *
   * Ordered by squared distance rather than a great-circle formula. Over the
   * few kilometres that separate neighbouring pincodes the difference cannot
   * change which one is closest, and this keeps it to one indexed scan without
   * PostGIS — which Railway's Postgres does not offer.
   *
   * Bounded to roughly 150km so a coordinate in the Indian Ocean returns
   * nothing instead of confidently naming a town 2,000km away.
   */
  async findNearest(latitude: number, longitude: number) {
    const MAX_DEGREES = 1.5;

    const [row] = await this.database
      .select(SELECT_PLACE)
      .from(pincodes)
      .where(
        and(
          isNotNull(pincodes.latitude),
          isNotNull(pincodes.longitude),
          sql`abs(${pincodes.latitude} - ${latitude}) < ${MAX_DEGREES}`,
          sql`abs(${pincodes.longitude} - ${longitude}) < ${MAX_DEGREES}`,
        ),
      )
      .orderBy(
        sql`(${pincodes.latitude} - ${latitude}) * (${pincodes.latitude} - ${latitude})
          + (${pincodes.longitude} - ${longitude}) * (${pincodes.longitude} - ${longitude})`,
      )
      .limit(1);

    return row ?? null;
  }

  /**
   * What delivery costs to one pincode, or null if nobody has set a rate.
   *
   * A missing row is not "unserviceable" — it means the flat default applies.
   * Reading it the other way would have made the whole of India undeliverable
   * the moment this table shipped empty, which is exactly how it shipped.
   */
  async findDeliveryRate(pincode: string): Promise<DeliveryRateRow | null> {
    const [row] = await this.database
      .select({
        pincode: deliveryRates.pincode,
        baseFeePaise: deliveryRates.baseFeePaise,
        freeAbovePaise: deliveryRates.freeAbovePaise,
        isServiceable: deliveryRates.isServiceable,
      })
      .from(deliveryRates)
      .where(eq(deliveryRates.pincode, pincode))
      .limit(1);

    return row ?? null;
  }

  /** Every rate an admin has set, with the place each one names. */
  async listDeliveryRates() {
    return this.database
      .select({
        pincode: deliveryRates.pincode,
        district: pincodes.district,
        state: pincodes.state,
        baseFeePaise: deliveryRates.baseFeePaise,
        freeAbovePaise: deliveryRates.freeAbovePaise,
        isServiceable: deliveryRates.isServiceable,
        updatedAt: deliveryRates.updatedAt,
      })
      .from(deliveryRates)
      .innerJoin(pincodes, eq(pincodes.pincode, deliveryRates.pincode))
      .orderBy(asc(pincodes.state), asc(pincodes.district), asc(deliveryRates.pincode));
  }

  async upsertDeliveryRate(input: {
    pincode: string;
    baseFeePaise: number;
    freeAbovePaise: number | null;
    isServiceable: boolean;
  }) {
    const values = {
      pincode: input.pincode,
      baseFeePaise: BigInt(input.baseFeePaise),
      freeAbovePaise: input.freeAbovePaise === null ? null : BigInt(input.freeAbovePaise),
      isServiceable: input.isServiceable,
      updatedAt: new Date(),
    };

    const [row] = await this.database
      .insert(deliveryRates)
      .values(values)
      .onConflictDoUpdate({ target: deliveryRates.pincode, set: values })
      .returning();

    return row;
  }

  /** Removes an override, returning the pincode to the flat default. */
  async deleteDeliveryRate(pincode: string) {
    const [row] = await this.database
      .delete(deliveryRates)
      .where(eq(deliveryRates.pincode, pincode))
      .returning({ pincode: deliveryRates.pincode });

    return row ?? null;
  }
}
