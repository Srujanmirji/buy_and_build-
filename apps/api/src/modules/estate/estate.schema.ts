import { and, eq, isNull, or, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

import { pincodes } from '../geo/geo.schema.js';
import { users } from '../identity/identity.schema.js';
import { reportReasonCheck } from '../reports/report-reasons.js';

export const estateSchema = pgSchema('estate');

export const listingStatus = estateSchema.enum('listing_status', [
  'draft',
  'pending_review',
  'under_review',
  'published',
  'changes_required',
  'paused',
  'unavailable',
  'rejected',
  'expired',
  'archived',
]);

/** A bedroom's size in whole feet. */
export interface BedroomSize {
  lengthFt: number;
  breadthFt: number;
}

/** One kind of room in a PG: beds per room (4 means four or more) and the rent for one bed. */
export interface PgRoomOption {
  sharing: number;
  rentPaise: number;
  hasAttachedBath?: boolean;
  hasAc?: boolean;
  bedsAvailable?: number | null;
  depositPaise?: number;
  totalBeds?: number;
  facilities?: Array<
    'cupboard' | 'tv' | 'bedding' | 'geyser' | 'ac' | 'attached_bathroom' | 'attached_balcony' | 'study_table'
  >;
}

/** When buyers may visit (V5). Times are HH:MM; present only when allDay is false. */
export interface VisitAvailability {
  days: 'everyday' | 'weekdays' | 'weekends';
  allDay: boolean;
  from?: string;
  to?: string;
}

/** Documents the owner says they hold (V8). Self-declared, never uploaded here. */
export interface LegalDocs {
  khata?: 'a_khata' | 'b_khata' | 'e_khata' | 'none';
  allotmentLetter?: boolean;
  saleDeed?: boolean;
  propertyTaxPaid?: boolean;
  occupancyCertificate?: boolean;
  encumbranceCertificate?: boolean;
  conversionCertificate?: boolean;
}

export const listingPurpose = estateSchema.enum('listing_purpose', ['sale', 'rent']);

export const propertyType = estateSchema.enum('property_type', [
  'apartment',
  'villa',
  'plot',
  'commercial_office',
  'commercial_shop',
  'warehouse',
  'industrial',
  'agricultural',
  'builder_floor',
  'serviced_apartment',
  'farmhouse',
  'other_residential',
  'hospitality',
  'other_commercial',
  'pg',
  'independent_house',
  'duplex',
  'penthouse',
]);

export const furnishing = estateSchema.enum('furnishing', [
  'unfurnished',
  'semi_furnished',
  'fully_furnished',
]);

export const ownerRelationship = estateSchema.enum('owner_relationship', [
  'owner',
  'authorized_agent',
  'exclusive_agent',
  'developer_rep',
]);

export const listings = estateSchema.table(
  'listings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    listingCode: text('listing_code').notNull().unique(),
    postedByUserId: uuid('posted_by_user_id')
      .notNull()
      .references(() => users.id),
    purpose: listingPurpose('purpose').notNull(),
    status: listingStatus('status').notNull().default('draft'),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    /** A YouTube link, stored as https://www.youtube.com/watch?v=ID. Beside, not instead of, an uploaded video. */
    videoUrl: text('video_url'),
    projectName: text('project_name'),
    /** The project this unit belongs to, when it has a project page; `projectName` stays for those that do not. */
    projectId: uuid('project_id').references((): AnyPgColumn => projects.id, { onDelete: 'set null' }),
    exactAddressPrivate: text('exact_address_private'),
    localityPublic: text('locality_public').notNull(),
    city: text('city').notNull(),
    state: text('state').notNull(),
    pincode: text('pincode').references(() => pincodes.pincode),
    landmark: text('landmark'),
    /** The neighbourhood inside the locality, e.g. "Shirur Park" in Vidyanagar. Public. */
    subLocality: text('sub_locality'),
    /** Tower or block name in a society. Public; the flat number is not. */
    towerName: text('tower_name'),
    /** How to reach the property, in the poster's words. Public. */
    directions: text('directions'),
    /** Flat, house or shop number. Private, like the written address. */
    unitNoPrivate: text('unit_no_private'),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    propertyType: propertyType('property_type').notNull(),
    bedrooms: smallint('bedrooms'),
    bathrooms: smallint('bathrooms'),
    balconies: smallint('balconies'),
    builtUpAreaSqft: integer('built_up_area_sqft'),
    carpetAreaSqft: integer('carpet_area_sqft'),
    superBuiltUpAreaSqft: integer('super_built_up_area_sqft'),
    /** A narrower kind within the type, e.g. "bare_shell" for an office; values per type in the service. */
    propertySubtype: text('property_subtype'),
    /** Where a shop sits, e.g. "mall" or "high_street". */
    locatedIn: text('located_in'),
    /** Sale only: a new property from the builder, or a resale. */
    transactionType: text('transaction_type'),
    /** Rent only: a monthly rental or a lease. */
    rentMode: text('rent_mode'),
    /** Rent only: the whole home, or a share of it. */
    occupancy: text('occupancy'),
    /**
     * The unit the poster gave the area in, so it reads back the same way.
     * Areas are still stored in sq ft, which search and sorting use; this is display only.
     */
    areaUnit: text('area_unit'),
    /** Each bedroom's size in feet, as the poster measured it. */
    bedroomSizes: jsonb('bedroom_sizes').$type<BedroomSize[]>().notNull().default(sql`'[]'::jsonb`),
    flooring: text('flooring').array().notNull().default(sql`'{}'::text[]`),
    otherRooms: text('other_rooms').array().notNull().default(sql`'{}'::text[]`),
    overlooking: text('overlooking').array().notNull().default(sql`'{}'::text[]`),
    priceIncludes: text('price_includes').array().notNull().default(sql`'{}'::text[]`),
    utilitiesIncluded: text('utilities_included').array().notNull().default(sql`'{}'::text[]`),
    rentOffers: text('rent_offers').array().notNull().default(sql`'{}'::text[]`),
    kitchenType: text('kitchen_type'),
    currentCondition: text('current_condition'),
    priceDisplay: text('price_display'),
    maintenancePeriod: text('maintenance_period'),
    parkingCharges: text('parking_charges'),
    paintingCharges: text('painting_charges'),
    coveredParking: smallint('covered_parking'),
    openParking: smallint('open_parking'),
    /** Agents only: brokerage in basis points of the price (100 = 1%). */
    brokerageBp: integer('brokerage_bp'),
    membershipChargePaise: bigint('membership_charge_paise', { mode: 'number' }),
    expectedRentalPaise: bigint('expected_rental_paise', { mode: 'number' }),
    isUnderLoan: boolean('is_under_loan'),
    hasSimilarUnits: boolean('has_similar_units'),
    isDepositNegotiable: boolean('is_deposit_negotiable'),
    /** Owners only: keep brokers from contacting them. The poster's preference, not shown publicly. */
    noBrokerResponses: boolean('no_broker_responses'),
    /** Part 1c: commercial, plot, PG and flatmate details; each kind's rules are in the service. */
    zoneType: text('zone_type'),
    locationHub: text('location_hub'),
    buildingType: text('building_type'),
    pantry: text('pantry'),
    electricityConnection: text('electricity_connection'),
    sewage: text('sewage'),
    foodCharges: text('food_charges'),
    pgManagedBy: text('pg_managed_by'),
    flatmateRoomType: text('flatmate_room_type'),
    locatedNear: text('located_near').array().notNull().default(sql`'{}'::text[]`),
    constructionTypes: text('construction_types').array().notNull().default(sql`'{}'::text[]`),
    weekendMeals: text('weekend_meals').array().notNull().default(sql`'{}'::text[]`),
    pgRentIncludes: text('pg_rent_includes').array().notNull().default(sql`'{}'::text[]`),
    commonAreas: text('common_areas').array().notNull().default(sql`'{}'::text[]`),
    allowedInHouse: text('allowed_in_house').array().notNull().default(sql`'{}'::text[]`),
    pgServices: text('pg_services').array().notNull().default(sql`'{}'::text[]`),
    flatmateRoomFeatures: text('flatmate_room_features').array().notNull().default(sql`'{}'::text[]`),
    idealFor: text('ideal_for').array().notNull().default(sql`'{}'::text[]`),
    currentBusiness: text('current_business').array().notNull().default(sql`'{}'::text[]`),
    seatsMin: smallint('seats_min'),
    seatsMax: smallint('seats_max'),
    cabins: smallint('cabins'),
    meetingRooms: smallint('meeting_rooms'),
    passengerLifts: smallint('passenger_lifts'),
    serviceLifts: smallint('service_lifts'),
    staircases: smallint('staircases'),
    privateWashrooms: smallint('private_washrooms'),
    sharedWashrooms: smallint('shared_washrooms'),
    entranceWidthFt: smallint('entrance_width_ft'),
    ceilingHeightFt: smallint('ceiling_height_ft'),
    floorsAllowed: smallint('floors_allowed'),
    openSides: smallint('open_sides'),
    roadWidthFt: smallint('road_width_ft'),
    leaseDurationYears: smallint('lease_duration_years'),
    leaseYearsRemaining: smallint('lease_years_remaining'),
    pgTotalBeds: smallint('pg_total_beds'),
    pgNoticeDays: smallint('pg_notice_days'),
    pgLockInDays: smallint('pg_lock_in_days'),
    plotLengthFt: integer('plot_length_ft'),
    plotBreadthFt: integer('plot_breadth_ft'),
    expectedRoiBp: integer('expected_roi_bp'),
    rentEscalationBp: integer('rent_escalation_bp'),
    currentLeaseRentPaise: bigint('current_lease_rent_paise', { mode: 'number' }),
    foodChargePaise: bigint('food_charge_paise', { mode: 'number' }),
    moveInChargePaise: bigint('move_in_charge_paise', { mode: 'number' }),
    electricityChargePaise: bigint('electricity_charge_paise', { mode: 'number' }),
    willModifyInteriors: boolean('will_modify_interiors'),
    isCornerProperty: boolean('is_corner_property'),
    isMainRoadFacing: boolean('is_main_road_facing'),
    hasFireNoc: boolean('has_fire_noc'),
    hasOccupancyCertificate: boolean('has_occupancy_certificate'),
    isPreLeased: boolean('is_pre_leased'),
    isDgUpsIncluded: boolean('is_dg_ups_included'),
    isManagerOnSite: boolean('is_manager_on_site'),
    isAllInclusivePrice: boolean('is_all_inclusive_price'),
    isTaxExcluded: boolean('is_tax_excluded'),
    bookingAmountPaise: bigint('booking_amount_paise', { mode: 'number' }),
    annualDuesPaise: bigint('annual_dues_paise', { mode: 'number' }),
    plotAreaSqft: integer('plot_area_sqft'),
    /**
     * Null until the poster says. It used to default to 'unfurnished', which
     * made every listing claim something nobody had told us.
     */
    furnishing: furnishing('furnishing'),
    propertyAgeYears: smallint('property_age_years'),
    totalFloors: smallint('total_floors'),
    propertyFloor: smallint('property_floor'),
    facing: text('facing'),
    /** Sale only: how the seller holds the title, which decides what a buyer can get a loan against. */
    ownershipType: text('ownership_type'),
    parking: text('parking'),
    amenities: text('amenities')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Item key to count, e.g. { "fan": 3, "geyser": 1 }; the contract lists the keys. */
    furnishingItems: jsonb('furnishing_items')
      .$type<Record<string, number>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    salePricePaise: bigint('sale_price_paise', { mode: 'bigint' }),
    monthlyRentPaise: bigint('monthly_rent_paise', { mode: 'bigint' }),
    maintenancePaise: bigint('maintenance_paise', { mode: 'bigint' }),
    securityDepositPaise: bigint('security_deposit_paise', { mode: 'bigint' }),
    isPriceNegotiable: boolean('is_price_negotiable').notNull().default(false),
    availableFrom: date('available_from'),
    /**
     * House rules for a rental, as the owner sets them. Each is null until the
     * owner answers, so an unanswered question never reads as a "no".
     * An empty preferred-tenants list means anyone.
     */
    preferredTenants: text('preferred_tenants').array().notNull().default(sql`'{}'::text[]`),
    nonVegAllowed: boolean('non_veg_allowed'),
    petsAllowed: boolean('pets_allowed'),
    isMaintenanceIncluded: boolean('is_maintenance_included'),
    waterSupply: text('water_supply'),
    hasGatedSecurity: boolean('has_gated_security'),
    lockInMonths: smallint('lock_in_months'),
    noticeMonths: smallint('notice_months'),
    /**
     * Ready to move in, or still being built. Null when the poster did not
     * say — a rental or a plot rarely needs it, and a guess would be a lie.
     */
    possessionStatus: text('possession_status'),
    /**
     * The project's RERA registration number, trimmed and upper-cased. The
     * service requires it on an under-construction sale and refuses it on a
     * rental; the database only caps its length until R2 adds the rule.
     */
    reraNumber: text('rera_number'),
    /** V2: "I'm posting this only on BuyNBuild". Owners only; private. */
    isExclusive: boolean('is_exclusive'),
    /** V4: false stops accounts registered as agents or builders from revealing the contact. Public. */
    shareWithAgents: boolean('share_with_agents').notNull().default(true),
    /** V5: when buyers may visit. Public. */
    visitAvailability: jsonb('visit_availability').$type<VisitAvailability>(),
    /** V6: who shows the property. Private; not on a PG, flatmates or plot/land. */
    shownBy: text('shown_by'),
    /** V7: a second Indian mobile, +91…, disclosed with the main number on reveal. Private. */
    secondaryPhone: text('secondary_phone'),
    /** V8: documents the owner says they hold. Public; sale listings only. */
    legalDocs: jsonb('legal_docs').$type<LegalDocs>(),
    /** V14: RERA-approved plot layout. Public; plot or land only. */
    reraApproved: boolean('rera_approved'),
    /**
     * A PG or co-living place rents beds, not the whole home. These are set on
     * a PG only; its monthly rent is the cheapest bed, kept in step by the
     * service, so price search and sorting need nothing new.
     */
    pgFor: text('pg_for'),
    pgSuitableFor: text('pg_suitable_for').array().notNull().default(sql`'{}'::text[]`),
    meals: text('meals').array().notNull().default(sql`'{}'::text[]`),
    gateClosesAt: time('gate_closes_at'),
    guestsAllowed: boolean('guests_allowed'),
    pgName: text('pg_name'),
    // ponytail: room options as jsonb, validated in the service; a table if they ever need their own queries.
    pgRoomOptions: jsonb('pg_room_options')
      .$type<PgRoomOption[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    relationship: ownerRelationship('relationship').notNull(),
    isVerified: boolean('is_verified').notNull().default(false),
    referralCode: text('referral_code'),
    reviewerFeedback: text('reviewer_feedback'),
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    // When the owner last said it is still available; a live listing expires
    // 60 days on. Every move back to live sets it again.
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }).notNull().defaultNow(),
    // The "still available?" reminder; it counts only when later than confirmedAt.
    expiryRemindedAt: timestamp('expiry_reminded_at', { withTimezone: true }),
    viewCount: integer('view_count').notNull().default(0),
    enquiryCount: integer('enquiry_count').notNull().default(0),
    phoneRevealCount: integer('phone_reveal_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'listings_preferred_tenants_check',
      sql`${table.preferredTenants} <@ array['family', 'bachelor_men', 'bachelor_women', 'company']::text[]`,
    ),
    check('listings_pg_for_check', sql`${table.pgFor} in ('men', 'women', 'anyone')`),
    check('listings_pg_suitable_for_check', sql`${table.pgSuitableFor} <@ array['students', 'working']::text[]`),
    check('listings_meals_check', sql`${table.meals} <@ array['breakfast', 'lunch', 'dinner']::text[]`),
    check('listings_pg_name_check', sql`char_length(${table.pgName}) <= 120`),
    check('listings_pg_room_options_check', sql`jsonb_typeof(${table.pgRoomOptions}) = 'array'`),
    // A PG is rented, says who it takes and has rooms; nothing else carries PG details.
    // Compared as text: a new enum value cannot be used in the transaction that adds it.
    check(
      'listings_pg_shape_check',
      sql`case when ${table.propertyType}::text = 'pg'
        then ${table.purpose} = 'rent' and jsonb_array_length(${table.pgRoomOptions}) <= 6
          and (${table.status} = 'draft' or (${table.pgFor} is not null and jsonb_array_length(${table.pgRoomOptions}) >= 1))
        else ${table.pgFor} is null and jsonb_array_length(${table.pgRoomOptions}) = 0 end`,
    ),
    check('listings_water_supply_check', sql`${table.waterSupply} in ('corporation', 'borewell', 'both', 'none')`),
    check('listings_transaction_type_check', sql`${table.transactionType} in ('new', 'resale')`),
    check('listings_rent_mode_check', sql`${table.rentMode} in ('rent', 'lease')`),
    check('listings_occupancy_check', sql`${table.occupancy} in ('whole', 'sharing', 'flatmates')`),
    check(
      'listings_area_unit_check',
      sql`${table.areaUnit} in ('sqft', 'sqyd', 'sqm', 'acre', 'hectare', 'cents', 'marla', 'bigha')`,
    ),
    check('listings_sub_locality_check', sql`char_length(${table.subLocality}) <= 160`),
    check('listings_tower_name_check', sql`char_length(${table.towerName}) <= 80`),
    check('listings_directions_check', sql`char_length(${table.directions}) <= 500`),
    check('listings_unit_no_private_check', sql`char_length(${table.unitNoPrivate}) <= 40`),
    check('listings_zone_type_check', sql`${table.zoneType} in ('industrial', 'commercial', 'residential', 'special_economic_zone', 'open_spaces', 'agricultural', 'transport_communication', 'public_utilities', 'other')`),
    check('listings_location_hub_check', sql`${table.locationHub} in ('it_park', 'business_park', 'other')`),
    check('listings_building_type_check', sql`${table.buildingType} in ('independent_house', 'business_park', 'mall', 'standalone_building', 'independent_shop')`),
    check('listings_pantry_check', sql`${table.pantry} in ('dry', 'wet', 'none')`),
    check('listings_electricity_connection_check', sql`${table.electricityConnection} in ('board', 'solar', 'both', 'none')`),
    check('listings_sewage_check', sql`${table.sewage} in ('open', 'underground', 'none')`),
    check('listings_food_charges_check', sql`${table.foodCharges} in ('included', 'per_meal', 'fixed_monthly')`),
    check('listings_pg_managed_by_check', sql`${table.pgManagedBy} in ('landlord', 'caretaker', 'professional')`),
    check('listings_flatmate_room_type_check', sql`${table.flatmateRoomType} in ('private_room', 'shared_room')`),
    check('listings_located_near_check', sql`${table.locatedNear} <@ array['entrance', 'elevator', 'stairs']::text[]`),
    check('listings_construction_types_check', sql`${table.constructionTypes} <@ array['shed', 'rooms', 'washroom', 'other']::text[]`),
    check('listings_weekend_meals_check', sql`${table.weekendMeals} <@ array['breakfast', 'lunch', 'dinner']::text[]`),
    check('listings_pg_rent_includes_check', sql`${table.pgRentIncludes} <@ array['laundry', 'electricity', 'water', 'wifi', 'housekeeping', 'dth']::text[]`),
    check('listings_common_areas_check', sql`${table.commonAreas} <@ array['living_room', 'kitchen', 'dining_hall', 'study_room', 'breakout_room']::text[]`),
    check('listings_allowed_in_house_check', sql`${table.allowedInHouse} <@ array['smoking', 'drinking', 'pets', 'visitors', 'party']::text[]`),
    check('listings_pg_services_check', sql`${table.pgServices} <@ array['laundry', 'room_cleaning', 'warden']::text[]`),
    check('listings_flatmate_room_features_check', sql`${table.flatmateRoomFeatures} <@ array['attached_bathroom', 'ac', 'balcony']::text[]`),
    check('listings_ideal_for_check', sql`cardinality(${table.idealFor}) <= 20`),
    check('listings_current_business_check', sql`cardinality(${table.currentBusiness}) <= 20`),
    check('listings_seats_min_check', sql`${table.seatsMin} between 0 and 10000`),
    check('listings_seats_max_check', sql`${table.seatsMax} between 0 and 10000`),
    check('listings_cabins_check', sql`${table.cabins} between 0 and 500`),
    check('listings_meeting_rooms_check', sql`${table.meetingRooms} between 0 and 500`),
    check('listings_passenger_lifts_check', sql`${table.passengerLifts} between 0 and 50`),
    check('listings_service_lifts_check', sql`${table.serviceLifts} between 0 and 50`),
    check('listings_staircases_check', sql`${table.staircases} between 0 and 50`),
    check('listings_private_washrooms_check', sql`${table.privateWashrooms} between 0 and 100`),
    check('listings_shared_washrooms_check', sql`${table.sharedWashrooms} between 0 and 100`),
    check('listings_entrance_width_ft_check', sql`${table.entranceWidthFt} between 1 and 500`),
    check('listings_ceiling_height_ft_check', sql`${table.ceilingHeightFt} between 1 and 200`),
    check('listings_floors_allowed_check', sql`${table.floorsAllowed} between 0 and 200`),
    check('listings_open_sides_check', sql`${table.openSides} between 1 and 4`),
    check('listings_road_width_ft_check', sql`${table.roadWidthFt} between 1 and 1000`),
    check('listings_lease_duration_years_check', sql`${table.leaseDurationYears} between 1 and 99`),
    check('listings_lease_years_remaining_check', sql`${table.leaseYearsRemaining} between 0 and 99`),
    check('listings_pg_total_beds_check', sql`${table.pgTotalBeds} between 1 and 5000`),
    check('listings_pg_notice_days_check', sql`${table.pgNoticeDays} between 0 and 365`),
    check('listings_pg_lock_in_days_check', sql`${table.pgLockInDays} between 0 and 730`),
    check('listings_plot_length_ft_check', sql`${table.plotLengthFt} between 1 and 100000`),
    check('listings_plot_breadth_ft_check', sql`${table.plotBreadthFt} between 1 and 100000`),
    check('listings_expected_roi_bp_check', sql`${table.expectedRoiBp} between 0 and 2000`),
    check('listings_video_url_check', sql`char_length(${table.videoUrl}) <= 200`),
    check('listings_rent_escalation_bp_check', sql`${table.rentEscalationBp} between 0 and 10000`),
    check('listings_current_lease_rent_paise_check', sql`${table.currentLeaseRentPaise} >= 0`),
    check('listings_food_charge_paise_check', sql`${table.foodChargePaise} >= 0`),
    check('listings_move_in_charge_paise_check', sql`${table.moveInChargePaise} >= 0`),
    check('listings_electricity_charge_paise_check', sql`${table.electricityChargePaise} >= 0`),
    check('listings_bedroom_sizes_check', sql`jsonb_typeof(${table.bedroomSizes}) = 'array' and jsonb_array_length(${table.bedroomSizes}) <= 20`),
    check('listings_flooring_check', sql`${table.flooring} <@ array['vitrified_tiles', 'ceramic_tiles', 'mosaic', 'marble', 'italian_marble', 'granite', 'wooden', 'cement', 'concrete', 'polished_concrete', 'other']::text[]`),
    check('listings_other_rooms_check', sql`${table.otherRooms} <@ array['pooja', 'study', 'servant', 'store']::text[]`),
    check('listings_overlooking_check', sql`${table.overlooking} <@ array['pool', 'park', 'club', 'main_road', 'other']::text[]`),
    check('listings_price_includes_check', sql`${table.priceIncludes} <@ array['plc', 'car_parking', 'club_membership']::text[]`),
    check('listings_utilities_included_check', sql`${table.utilitiesIncluded} <@ array['electricity', 'water']::text[]`),
    check('listings_rent_offers_check', sql`${table.rentOffers} <@ array['free_rental_agreement', 'free_police_verification', 'zero_brokerage', 'fifteen_days_rent_off', 'one_month_rent_off', 'one_month_deposit', 'deposit_10_percent_off', 'deposit_30_percent_off', 'free_deep_cleaning', 'free_painting']::text[]`),
    check('listings_kitchen_type_check', sql`${table.kitchenType} in ('modular', 'semi_modular', 'regular')`),
    check('listings_current_condition_check', sql`${table.currentCondition} in ('vacant', 'rented', 'own_business', 'new')`),
    check('listings_price_display_check', sql`${table.priceDisplay} in ('fixed', 'negotiable', 'onwards', 'call_for_price')`),
    check('listings_maintenance_period_check', sql`${table.maintenancePeriod} in ('monthly', 'quarterly', 'half_yearly', 'yearly', 'one_time')`),
    check('listings_parking_charges_check', sql`${table.parkingCharges} in ('included', 'separate')`),
    check('listings_painting_charges_check', sql`${table.paintingCharges} in ('none', 'as_per_cost', 'one_month', 'custom')`),
    check('listings_covered_parking_check', sql`${table.coveredParking} between 0 and 50`),
    check('listings_open_parking_check', sql`${table.openParking} between 0 and 50`),
    check('listings_brokerage_bp_check', sql`${table.brokerageBp} between 0 and 1000`),
    check('listings_membership_charge_paise_check', sql`${table.membershipChargePaise} >= 0`),
    check('listings_expected_rental_paise_check', sql`${table.expectedRentalPaise} >= 0`),
    check('listings_lock_in_check', sql`${table.lockInMonths} between 0 and 120`),
    check('listings_notice_check', sql`${table.noticeMonths} between 0 and 12`),
    check('listings_furnishing_items_check', sql`jsonb_typeof(${table.furnishingItems}) = 'object'`),
    check('listings_latitude_check', sql`${table.latitude} between -90 and 90`),
    check('listings_longitude_check', sql`${table.longitude} between -180 and 180`),
    check('listings_bedrooms_check', sql`${table.bedrooms} >= 0`),
    check('listings_bathrooms_check', sql`${table.bathrooms} >= 0`),
    check('listings_balconies_check', sql`${table.balconies} >= 0`),
    check('listings_built_up_area_sqft_check', sql`${table.builtUpAreaSqft} > 0`),
    check('listings_carpet_area_sqft_check', sql`${table.carpetAreaSqft} > 0`),
    check('listings_super_built_up_area_sqft_check', sql`${table.superBuiltUpAreaSqft} > 0`),
    check('listings_booking_amount_paise_check', sql`${table.bookingAmountPaise} >= 0`),
    check('listings_annual_dues_paise_check', sql`${table.annualDuesPaise} >= 0`),
    check('listings_plot_area_sqft_check', sql`${table.plotAreaSqft} > 0`),
    check('listings_property_age_years_check', sql`${table.propertyAgeYears} >= 0`),
    check(
      'listings_ownership_type_check',
      sql`${table.ownershipType} in ('freehold', 'leasehold', 'cooperative_society', 'power_of_attorney')`,
    ),
    check('listings_sale_price_paise_check', sql`${table.salePricePaise} >= 0`),
    check('listings_monthly_rent_paise_check', sql`${table.monthlyRentPaise} >= 0`),
    check('listings_maintenance_paise_check', sql`${table.maintenancePaise} >= 0`),
    check('listings_security_deposit_paise_check', sql`${table.securityDepositPaise} >= 0`),
    check('listings_rera_number_length_check', sql`char_length(${table.reraNumber}) <= 60`),
    check(
      'listings_shown_by_check',
      sql`${table.shownBy} in ('owner', 'neighbour', 'friend_relative', 'security', 'tenant', 'other')`,
    ),
    check('listings_secondary_phone_check', sql`${table.secondaryPhone} ~ '^\\+91[6-9][0-9]{9}$'`),
    check('listings_visit_availability_check', sql`jsonb_typeof(${table.visitAvailability}) = 'object'`),
    check('listings_legal_docs_check', sql`jsonb_typeof(${table.legalDocs}) = 'object'`),
    check(
      'listings_possession_status_check',
      sql`${table.possessionStatus} in ('ready', 'under_construction')`,
    ),
    check(
      'listing_has_a_price',
      sql`${table.status} = 'draft'
        or (${table.purpose} = 'sale' and ${table.salePricePaise} is not null)
        or (${table.purpose} = 'rent' and ${table.monthlyRentPaise} is not null)`,
    ),
    index('listings_browse_idx')
      .on(table.city, table.purpose, table.propertyType, table.publishedAt.desc().nullsFirst())
      .where(sql`${table.status} = 'published'`),
    index('listings_posted_by_idx').on(table.postedByUserId, table.updatedAt.desc().nullsFirst()),
    index('listings_moderation_idx')
      .on(table.status, table.createdAt)
      .where(sql`${table.status} in ('pending_review', 'under_review')`),
    index('listings_coords_idx')
      .on(table.latitude, table.longitude)
      .where(sql`${table.status} = 'published'`),
    // The search's place filter is `city ilike … or pincode = any (…)`: one
    // index for each half, so Postgres combines them instead of scanning.
    index('listings_city_trgm_idx')
      .using('gin', table.city.op('gin_trgm_ops'))
      .where(sql`${table.status} = 'published'`),
    index('listings_pincode_idx').on(table.pincode).where(sql`${table.status} = 'published'`),
    index('listings_amenities_idx').using('gin', table.amenities).where(sql`${table.status} = 'published'`),
    // The daily expiry scan.
    index('listings_confirmed_idx').on(table.confirmedAt).where(sql`${table.status} = 'published'`),
  ],
);

/** ListingPhotoTag in the contract; one list for every kind of property. */
export const LISTING_PHOTO_TAGS = [
  'exterior', 'building', 'entrance', 'living_room', 'dining_room', 'bedroom', 'bathroom',
  'kitchen', 'balcony', 'view', 'parking', 'amenities', 'common_area', 'single_room',
  'double_sharing_room', 'triple_sharing_room', 'reception', 'workstations', 'cabin',
  'meeting_room', 'pantry', 'washroom', 'shop_front', 'interior', 'plot', 'road', 'master_plan',
  'location_map', 'other',
] as const;

/**
 * Live and not yet checked, or an agent's or builder's listing hidden until it is
 * let through. The review queue and the admin's count of it both use this.
 */
export const AWAITING_REVIEW = or(
  and(eq(listings.status, 'published'), isNull(listings.reviewedAt)),
  eq(listings.status, 'pending_review'),
);

export const listingMedia = estateSchema.table(
  'listing_media',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    url: text('url').notNull(),
    /**
     * Set when the bytes are ours, in the storage module; null for a photo
     * that only exists as a URL elsewhere. `url` is then the public path that
     * serves these bytes, so every reader keeps using `url` alone.
     */
    storageKey: text('storage_key'),
    contentType: text('content_type'),
    sizeBytes: integer('size_bytes'),
    caption: text('caption'),
    /** What a photo shows; ListingPhotoTag in the contract. Floor plans and videos have none. */
    tag: text('tag'),
    isCover: boolean('is_cover').notNull().default(false),
    sortOrder: smallint('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /**
     * Set when an admin took the photo off the public listing. The row stays
     * so the owner can see what went and why; removal clears is_cover, so the
     * one-cover index only ever holds a live photo.
     */
    removedAt: timestamp('removed_at', { withTimezone: true }),
    removedReason: text('removed_reason'),
    removedBy: uuid('removed_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (table) => [
    check('listing_media_kind_check', sql`${table.kind} in ('photo', 'floor_plan', 'video', 'voice_over')`),
    check(
      'listing_media_tag_check',
      sql.raw(`tag in (${LISTING_PHOTO_TAGS.map((tag) => `'${tag}'`).join(', ')})`),
    ),
    check(
      'listing_media_removed_check',
      sql`(${table.removedAt} is null and ${table.removedReason} is null) or (${table.removedAt} is not null and ${table.removedReason} is not null and char_length(${table.removedReason}) between 3 and 300)`,
    ),
    index('listing_media_listing_idx').on(table.listingId, table.sortOrder),
    uniqueIndex('listing_media_one_cover_idx')
      .on(table.listingId)
      .where(sql`${table.isCover}`),
  ],
);

export const listingDocuments = estateSchema.table(
  'listing_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    storageKey: text('storage_key').notNull(),
    fileName: text('file_name').notNull(),
    /** Bytes stored, for the per-account media quota; null on rows from before it was kept. */
    sizeBytes: integer('size_bytes'),
    uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'listing_documents_kind_check',
      sql`${table.kind} in ('ownership_proof', 'agent_authorization')`,
    ),
    index('listing_documents_listing_idx').on(table.listingId),
  ],
);

export const LISTING_REPORT_REASONS = ['listed_by_broker', 'sold_or_rented', 'wrong_info', 'not_genuine', 'abusive'] as const;
export type ListingReportReason = (typeof LISTING_REPORT_REASONS)[number];

/**
 * A buyer saying a listing is not what it claims: a broker posing as the
 * owner, a flat already let, details that are wrong.
 *
 * One open report per person per listing — a partial unique index, so the
 * same person reporting again changes nothing, while a report an admin has
 * resolved does not stop them reporting the listing a second time later.
 * Who reported is never shown to the poster.
 */
export const listingReports = estateSchema.table(
  'listing_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    reporterUserId: uuid('reporter_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedBy: uuid('resolved_by').references(() => users.id),
    resolution: text('resolution'),
  },
  (table) => [
    check(
      'listing_reports_reason_check',
      sql.raw(`reason in (${LISTING_REPORT_REASONS.map((reason) => `'${reason}'`).join(', ')})`),
    ),
    check('listing_reports_note_check', sql`length(${table.note}) <= 500`),
    check('listing_reports_resolution_check', sql`${table.resolution} in ('dismissed', 'taken_down')`),
    check(
      'listing_reports_resolved_together',
      sql`(${table.resolvedAt} is null) = (${table.resolution} is null)`,
    ),
    uniqueIndex('listing_reports_one_open_per_person_idx')
      .on(table.listingId, table.reporterUserId)
      .where(sql`${table.resolvedAt} is null`),
    index('listing_reports_open_idx')
      .on(table.listingId)
      .where(sql`${table.resolvedAt} is null`),
  ],
);

/**
 * Listings a buyer has saved to come back to.
 *
 * One row per person per listing — the primary key makes saving twice a
 * no-op. Both sides cascade: a deleted account or listing takes its saves
 * with it.
 */
export const shortlistedListings = estateSchema.table(
  'shortlisted_listings',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** When this saver was last told of a price drop: at most one notice a day. */
    priceNotifiedAt: timestamp('price_notified_at', { withTimezone: true }),
    /** When this saver was last told the listing was sold or let: at most one notice a day. */
    unavailableNotifiedAt: timestamp('unavailable_notified_at', { withTimezone: true }),
  },
  (table) => [
    primaryKey({ name: 'shortlisted_listings_pk', columns: [table.userId, table.listingId] }),
    // A buyer's saved list, newest first.
    index('shortlisted_listings_by_user_idx').on(table.userId, table.createdAt.desc()),
  ],
);

/**
 * A buyer's saved search, kept on the server so it can tell them about new
 * matches. `apiQuery` is exactly what the web sent to /v1/listings/search, so
 * the alert job runs the same search; `url` is where it opens on the site.
 */
/**
 * What a buyer or tenant is looking for (part 1e of the onboarding spec,
 * decided 2026-12-12). Approved agents and builders, and owners with a live
 * listing, browse it without the buyer's name or number; the buyer's number
 * reaches a responder only when `contact_preference` is `share_phone`, read
 * live from identity, never copied here.
 */
export const buyerRequirements = estateSchema.table(
  'buyer_requirements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('open'),
    intent: text('intent').notNull(),
    propertyTypes: text('property_types').array().notNull(),
    city: text('city').notNull(),
    localities: text('localities').array().notNull().default(sql`'{}'::text[]`),
    budgetMinPaise: bigint('budget_min_paise', { mode: 'number' }),
    budgetMaxPaise: bigint('budget_max_paise', { mode: 'number' }),
    areaMinSqft: integer('area_min_sqft'),
    areaMaxSqft: integer('area_max_sqft'),
    /** As search counts them: 0 is a 1 RK or studio, 4 is four or more. */
    bedrooms: smallint('bedrooms').array().notNull().default(sql`'{}'::smallint[]`),
    furnishing: text('furnishing').array().notNull().default(sql`'{}'::text[]`),
    possession: text('possession'),
    contactPreference: text('contact_preference').notNull(),
    note: text('note'),
    removedReason: text('removed_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('buyer_requirements_status_check', sql`${table.status} in ('open', 'closed', 'removed')`),
    check('buyer_requirements_intent_check', sql`${table.intent} in ('buy', 'rent')`),
    check(
      'buyer_requirements_property_types_check',
      sql`cardinality(${table.propertyTypes}) between 1 and 10 and ${table.propertyTypes} <@ array[${sql.raw(
        propertyType.enumValues.map((value) => `'${value}'`).join(', '),
      )}]::text[]`,
    ),
    check('buyer_requirements_city_check', sql`char_length(${table.city}) between 1 and 120`),
    check('buyer_requirements_localities_check', sql`cardinality(${table.localities}) <= 10`),
    check(
      'buyer_requirements_budget_check',
      sql`${table.budgetMinPaise} >= 0 and ${table.budgetMaxPaise} >= 0 and ${table.budgetMinPaise} <= ${table.budgetMaxPaise}`,
    ),
    check(
      'buyer_requirements_area_check',
      sql`${table.areaMinSqft} >= 1 and ${table.areaMaxSqft} >= 1 and ${table.areaMinSqft} <= ${table.areaMaxSqft}`,
    ),
    check('buyer_requirements_bedrooms_check', sql`${table.bedrooms} <@ array[0, 1, 2, 3, 4]::smallint[]`),
    check(
      'buyer_requirements_furnishing_check',
      sql`${table.furnishing} <@ array['unfurnished', 'semi_furnished', 'fully_furnished']::text[]`,
    ),
    check(
      'buyer_requirements_possession_check',
      sql`${table.possession} is null or (${table.intent} = 'buy' and ${table.possession} in ('ready', 'under_construction'))`,
    ),
    check(
      'buyer_requirements_contact_preference_check',
      sql`${table.contactPreference} in ('share_phone', 'in_app')`,
    ),
    check('buyer_requirements_note_check', sql`char_length(${table.note}) <= 1000`),
    index('buyer_requirements_browse_idx').on(table.status, table.city, table.updatedAt.desc()),
    index('buyer_requirements_user_idx').on(table.userId),
    // Browse reads open requirements newest first, with or without a city matched as lower(city).
    index('buyer_requirements_open_idx').on(table.updatedAt.desc().nullsFirst()).where(sql`${table.status} = 'open'`),
    index('buyer_requirements_open_city_idx')
      .on(sql`lower(${table.city})`, table.updatedAt.desc().nullsFirst())
      .where(sql`${table.status} = 'open'`),
  ],
);

/** One per responder per requirement; the listing, if any, is the responder's own live one. */
export const requirementResponses = estateSchema.table(
  'requirement_responses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requirementId: uuid('requirement_id')
      .notNull()
      .references(() => buyerRequirements.id, { onDelete: 'cascade' }),
    responderUserId: uuid('responder_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    listingId: uuid('listing_id').references(() => listings.id, { onDelete: 'set null' }),
    message: text('message').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** Taken down by staff after a report. The row stays, so its author cannot post it again. */
    removedAt: timestamp('removed_at', { withTimezone: true }),
    /** The buyer's one answer: it gives this responder the buyer's number, with or without words. */
    repliedAt: timestamp('replied_at', { withTimezone: true }),
    replyMessage: text('reply_message'),
  },
  (table) => [
    check('requirement_responses_reply_check', sql`char_length(${table.replyMessage}) between 1 and 500`),
    check('requirement_responses_reply_dated_check', sql`${table.replyMessage} is null or ${table.repliedAt} is not null`),
    uniqueIndex('requirement_responses_once_idx').on(table.requirementId, table.responderUserId),
    index('requirement_responses_responder_idx').on(table.responderUserId),
    check('requirement_responses_message_check', sql`char_length(${table.message}) between 1 and 1000`),
  ],
);

/**
 * Reports on a buyer's requirement or on a response to one. The same rules as
 * page reports: one open report per person, the reporter is never shown, and
 * staff close every open report with one decision.
 */
export const requirementReports = estateSchema.table(
  'requirement_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requirementId: uuid('requirement_id').references(() => buyerRequirements.id, { onDelete: 'cascade' }),
    responseId: uuid('response_id').references(() => requirementResponses.id, { onDelete: 'cascade' }),
    reporterUserId: uuid('reporter_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    note: text('note'),
    /**
     * The reported text as it read then: the author can edit a requirement
     * afterwards. Cut to size in code, so a report never fails on its length.
     */
    content: text('content'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedBy: uuid('resolved_by').references(() => users.id),
    resolution: text('resolution'),
  },
  (table) => [
    check('requirement_reports_one_subject', sql`num_nonnulls(${table.requirementId}, ${table.responseId}) = 1`),
    check('requirement_reports_reason_check', reportReasonCheck),
    check('requirement_reports_note_check', sql`length(${table.note}) <= 500`),
    check('requirement_reports_resolution_check', sql`${table.resolution} in ('dismissed', 'actioned')`),
    check('requirement_reports_resolved_together', sql`(${table.resolvedAt} is null) = (${table.resolution} is null)`),
    uniqueIndex('requirement_reports_one_open_per_person_requirement_idx')
      .on(table.requirementId, table.reporterUserId)
      .where(sql`${table.resolvedAt} is null and ${table.requirementId} is not null`),
    uniqueIndex('requirement_reports_one_open_per_person_response_idx')
      .on(table.responseId, table.reporterUserId)
      .where(sql`${table.resolvedAt} is null and ${table.responseId} is not null`),
    // The queue reads only open reports.
    index('requirement_reports_open_idx').on(table.createdAt).where(sql`${table.resolvedAt} is null`),
  ],
);

export const savedSearches = estateSchema.table(
  'saved_searches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    url: text('url').notNull(),
    apiQuery: jsonb('api_query').$type<Record<string, string>>().notNull(),
    /** Listings published after this are "new" for the next alert. */
    newSince: timestamp('new_since', { withTimezone: true }).notNull().defaultNow(),
    /** When the last alert went out; alerts are at most one a day per search. */
    lastNotifiedAt: timestamp('last_notified_at', { withTimezone: true }),
    /** When the alert job last looked, so a search with no matches does not starve the rest. */
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('saved_searches_user_url_idx').on(table.userId, table.url),
    check('saved_searches_url_check', sql`${table.url} ~ '^/properties/[A-Za-z0-9/_?=&,.%+-]*$'`),
    index('saved_searches_alert_idx').on(table.lastCheckedAt),
  ],
);

/** Where a project page is in its life: the same review path as a listing. */
export const projectStatus = estateSchema.enum('project_status', [
  'draft',
  'pending_review',
  'published',
  'changes_required',
  'archived',
]);

export const constructionStatus = estateSchema.enum('construction_status', [
  'upcoming',
  'under_construction',
  'ready',
]);

/**
 * A builder, run by one approved builder or developer representative. No
 * phone or email: contact goes through the rep's account and the reveal flow,
 * as for listings, so a number can never reach a public payload.
 */
export const builders = estateSchema.table(
  'builders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    logoUrl: text('logo_url'),
    establishedYear: smallint('established_year'),
    website: text('website'),
    managedByUserId: uuid('managed_by_user_id')
      .notNull()
      .unique()
      .references(() => users.id),
    /** Set by staff after seeing a registration document; never by the builder. */
    isVerified: boolean('is_verified').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('builders_slug_check', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check('builders_established_year_check', sql`${table.establishedYear} between 1900 and 2100`),
    check('builders_website_check', sql`${table.website} ~ '^https?://'`),
  ],
);

/** A new-build project: towers or plots under one name, by one builder. */
export const projects = estateSchema.table(
  'projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectCode: text('project_code').notNull().unique(),
    builderId: uuid('builder_id')
      .notNull()
      .references(() => builders.id),
    postedByUserId: uuid('posted_by_user_id')
      .notNull()
      .references(() => users.id),
    status: projectStatus('status').notNull().default('draft'),
    constructionStatus: constructionStatus('construction_status').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    /** Shown only when given; never guessed. */
    launchDate: date('launch_date'),
    possessionDate: date('possession_date'),
    localityPublic: text('locality_public').notNull(),
    city: text('city').notNull(),
    state: text('state').notNull(),
    pincode: text('pincode').references(() => pincodes.pincode),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    landAreaSqft: integer('land_area_sqft'),
    towerCount: smallint('tower_count'),
    totalUnits: integer('total_units'),
    amenities: text('amenities')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    reraNumber: text('rera_number'),
    reraState: text('rera_state'),
    /** The "RERA verified" badge shows only when staff have checked the number. */
    reraVerifiedAt: timestamp('rera_verified_at', { withTimezone: true }),
    reviewerFeedback: text('reviewer_feedback'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('projects_latitude_check', sql`${table.latitude} between -90 and 90`),
    check('projects_longitude_check', sql`${table.longitude} between -180 and 180`),
    check('projects_land_area_check', sql`${table.landAreaSqft} > 0`),
    check('projects_tower_count_check', sql`${table.towerCount} > 0`),
    check('projects_total_units_check', sql`${table.totalUnits} > 0`),
    // Decided 2026-11-04: nothing still being built goes live without a RERA number.
    check(
      'projects_rera_check',
      sql`${table.status} in ('draft', 'changes_required')
        or ${table.constructionStatus} = 'ready'
        or (${table.reraNumber} is not null and ${table.reraState} is not null)`,
    ),
    index('projects_browse_idx')
      .on(table.city, table.publishedAt.desc().nullsFirst())
      .where(sql`${table.status} = 'published'`),
    index('projects_builder_idx').on(table.builderId),
    index('projects_posted_by_idx').on(table.postedByUserId, table.updatedAt.desc()),
    index('projects_moderation_idx')
      .on(table.status, table.updatedAt)
      .where(sql`${table.status} = 'pending_review'`),
    index('projects_coords_idx')
      .on(table.latitude, table.longitude)
      .where(sql`${table.status} = 'published'`),
  ],
);

/** The unit mix. A project's price range and BHK list are computed from these on read. */
export const projectConfigurations = estateSchema.table(
  'project_configurations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    propertyType: propertyType('property_type').notNull(),
    bedrooms: smallint('bedrooms'),
    carpetAreaSqft: integer('carpet_area_sqft'),
    builtUpAreaSqft: integer('built_up_area_sqft'),
    pricePaiseFrom: bigint('price_paise_from', { mode: 'number' }),
    pricePaiseTo: bigint('price_paise_to', { mode: 'number' }),
    sortOrder: smallint('sort_order').notNull().default(0),
  },
  (table) => [
    check('project_configurations_bedrooms_check', sql`${table.bedrooms} >= 0`),
    check('project_configurations_carpet_check', sql`${table.carpetAreaSqft} > 0`),
    check('project_configurations_built_up_check', sql`${table.builtUpAreaSqft} > 0`),
    check('project_configurations_price_from_check', sql`${table.pricePaiseFrom} > 0`),
    check(
      'project_configurations_price_to_check',
      sql`${table.pricePaiseTo} is null or ${table.pricePaiseFrom} is null or ${table.pricePaiseTo} >= ${table.pricePaiseFrom}`,
    ),
    index('project_configurations_project_idx').on(table.projectId, table.sortOrder),
  ],
);

/** Photos and floor plans, stored and served the same way as listing photos. */
export const projectMedia = estateSchema.table(
  'project_media',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    url: text('url').notNull(),
    storageKey: text('storage_key').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    isCover: boolean('is_cover').notNull().default(false),
    sortOrder: smallint('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('project_media_kind_check', sql`${table.kind} in ('photo', 'floor_plan')`),
    index('project_media_project_idx').on(table.projectId, table.sortOrder),
    uniqueIndex('project_media_one_cover_idx')
      .on(table.projectId)
      .where(sql`${table.isCover}`),
  ],
);

export const PAGE_REPORT_REASONS = ['wrong_info', 'not_genuine', 'abusive'] as const;
export type PageReportReason = (typeof PAGE_REPORT_REASONS)[number];

/**
 * A signed-in person reporting a project or a builder (App Review 1.2): wrong
 * details, not genuine (a fake project or someone else's RERA number), or
 * abusive. Exactly one of the two is set.
 *
 * Kept apart from listing_reports because those hide a listing at three
 * reports and resolve by rejecting it; a builder has no status to hide, and a
 * project is taken down through its own moderation. The rules otherwise match:
 * one open report per person per page, the reporter is never shown, and staff
 * close every open report on a page with one decision.
 */
export const pageReports = estateSchema.table(
  'page_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    builderId: uuid('builder_id').references(() => builders.id, { onDelete: 'cascade' }),
    reporterUserId: uuid('reporter_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedBy: uuid('resolved_by').references(() => users.id),
    resolution: text('resolution'),
  },
  (table) => [
    check('page_reports_one_subject', sql`num_nonnulls(${table.projectId}, ${table.builderId}) = 1`),
    check(
      'page_reports_reason_check',
      sql.raw(`reason in (${PAGE_REPORT_REASONS.map((reason) => `'${reason}'`).join(', ')})`),
    ),
    check('page_reports_note_check', sql`length(${table.note}) <= 500`),
    check('page_reports_resolution_check', sql`${table.resolution} in ('dismissed', 'actioned')`),
    check('page_reports_resolved_together', sql`(${table.resolvedAt} is null) = (${table.resolution} is null)`),
    uniqueIndex('page_reports_one_open_per_person_project_idx')
      .on(table.projectId, table.reporterUserId)
      .where(sql`${table.resolvedAt} is null and ${table.projectId} is not null`),
    uniqueIndex('page_reports_one_open_per_person_builder_idx')
      .on(table.builderId, table.reporterUserId)
      .where(sql`${table.resolvedAt} is null and ${table.builderId} is not null`),
    // The queue reads only open reports.
    index('page_reports_open_idx').on(table.createdAt).where(sql`${table.resolvedAt} is null`),
  ],
);
