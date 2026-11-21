import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  doublePrecision,
  index,
  pgSchema,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const geoSchema = pgSchema('geo');

export const postOfficesRaw = geoSchema.table('post_offices_raw', {
  circlename: text('circlename'),
  regionname: text('regionname'),
  divisionname: text('divisionname'),
  officename: text('officename'),
  pincode: text('pincode'),
  officetype: text('officetype'),
  delivery: text('delivery'),
  district: text('district'),
  statename: text('statename'),
  latitude: text('latitude'),
  longitude: text('longitude'),
});

export const pincodes = geoSchema.table(
  'pincodes',
  {
    pincode: text('pincode').primaryKey(),
    district: text('district').notNull(),
    state: text('state').notNull(),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    isDeliverable: boolean('is_deliverable').notNull().default(true),
    /**
     * The areas this pincode covers, from India Post's office names with the
     * "S.O"/"B.O" suffixes stripped — what people actually call the place.
     * Offered as suggestions when someone types a locality.
     */
    localities: text('localities').array().notNull().default(sql`'{}'::text[]`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('pincodes_pincode_check', sql`${table.pincode} ~ '^[1-9][0-9]{5}$'`),
    check('pincodes_latitude_check', sql`${table.latitude} between -90 and 90`),
    check('pincodes_longitude_check', sql`${table.longitude} between -180 and 180`),
    index('pincodes_state_district_idx').on(table.state, table.district),
    index('pincodes_coords_idx').on(table.latitude, table.longitude),
    // Listing search matches a place against `district ilike …`.
    index('pincodes_district_trgm_idx').using('gin', table.district.op('gin_trgm_ops')),
  ],
);

export const deliveryRates = geoSchema.table(
  'delivery_rates',
  {
    pincode: text('pincode')
      .primaryKey()
      .references(() => pincodes.pincode, { onDelete: 'cascade' }),
    baseFeePaise: bigint('base_fee_paise', { mode: 'bigint' }).notNull(),
    freeAbovePaise: bigint('free_above_paise', { mode: 'bigint' }),
    isServiceable: boolean('is_serviceable').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('delivery_rates_base_fee_paise_check', sql`${table.baseFeePaise} >= 0`),
    check('delivery_rates_free_above_paise_check', sql`${table.freeAbovePaise} >= 0`),
  ],
);
