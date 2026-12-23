import { and, asc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { escapeLike } from './city-names.js';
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
  localities: pincodes.localities,
};

/** India Post's own mark on the 120 pincodes it gives no district or state. */
const NO_DISTRICT = 'NA';

/** A place offered while somebody types. */
export interface SuggestedPlaceRow {
  pincode: string;
  district: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  isDeliverable: boolean;
}

export interface DeliveryRateRow {
  pincode: string;
  baseFeePaise: bigint;
  freeAbovePaise: bigint | null;
  isServiceable: boolean;
}

export class GeoRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /**
   * A pincode without a district takes its nearest neighbour's: some are parcel
   * centres, others villages people live in. Null when it has no position either.
   */
  async findByPincode(pincode: string) {
    const [row] = await this.database
      .select(SELECT_PLACE)
      .from(pincodes)
      .where(eq(pincodes.pincode, pincode))
      .limit(1);

    if (row?.district !== NO_DISTRICT) return row ?? null;
    if (row.latitude === null || row.longitude === null) return null;
    const neighbour = await this.findNearest(row.latitude, row.longitude);
    return neighbour && { ...row, district: neighbour.district, state: neighbour.state };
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
   * Type-ahead over district names, on any word: "Delhi" finds "New Delhi".
   *
   * One row per district rather than every pincode in it: Bengaluru alone has
   * hundreds, and a dropdown that lists them all is not a dropdown. The
   * pincode that stands in is the one whose own area carries the district's
   * name ("Pune" is 411001), or else the one nearest the district's middle.
   * The lowest number is neither: Pune's is a hill town far from the city.
   */
  async searchDistricts(query: string, limit = 8) {
    const typed = escapeLike(query);
    const result = await this.database.execute<SuggestedPlaceRow & Record<string, unknown>>(sql`
      with matched as (
        select pincode, district, state, latitude, longitude, is_deliverable,
          lower(district) in (select lower(area) from unnest(localities) as area) as is_named,
          power(latitude - avg(latitude) over district_rows, 2)
            + power(longitude - avg(longitude) over district_rows, 2) as from_middle
        from ${pincodes}
        where (district ilike ${`${typed}%`} or district ilike ${`% ${typed}%`}) and district <> ${NO_DISTRICT}
        window district_rows as (partition by district, state)
      ), chosen as (
        select distinct on (district, state) *
        from matched
        order by district, state, is_named desc,
          case when is_named then null else from_middle end asc nulls last, pincode
      )
      select pincode, district, state, latitude, longitude, is_deliverable as "isDeliverable"
      from chosen
      order by district ilike ${`${typed}%`} desc, district, state
      limit ${limit}
    `);
    return result.rows;
  }

  /**
   * Type-ahead over the areas each pincode covers: "Andheri", "Whitefield".
   *
   * One row per pincode, an exact name before a longer one.
   * shortcut: unnests every pincode's areas, a full scan of a 19,586-row
   * table; add an index on the names if this shows up in the slow queries.
   */
  async searchAreas(query: string, limit = 8) {
    const typed = escapeLike(query);
    const result = await this.database.execute<
      SuggestedPlaceRow & { area: string; localities: string[] } & Record<string, unknown>
    >(sql`
      select * from (
        select distinct on (pincode) pincode, district, state, latitude, longitude,
          is_deliverable as "isDeliverable", localities, area
        from ${pincodes} cross join lateral unnest(localities) as area
        where area ilike ${`${typed}%`} and district <> ${NO_DISTRICT}
        order by pincode, length(area), area
      ) as found
      order by length(area), area, pincode
      limit ${limit}
    `);
    return result.rows;
  }

  /** The places with these pincodes, in no particular order; unknown ones are left out. */
  async findPlaces(codes: string[]) {
    if (codes.length === 0) return [];
    return this.database.select(SELECT_PLACE).from(pincodes).where(inArray(pincodes.pincode, codes));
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
          ne(pincodes.district, NO_DISTRICT),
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
