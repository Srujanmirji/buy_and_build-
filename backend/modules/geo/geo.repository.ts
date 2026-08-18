import { and, asc, eq, ilike, isNotNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { pincodes } from './geo.schema.js';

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

export class GeoRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async findByPincode(pincode: string) {
    const [row] = await this.database
      .select(SELECT_PLACE)
      .from(pincodes)
      .where(eq(pincodes.pincode, pincode))
      .limit(1);

    return row ?? null;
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
}
