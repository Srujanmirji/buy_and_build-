import type { Executor } from '../../notifications/notifications.repository.js';
import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { agents, ledgerEntries, settings } from '../../referral/referral.schema.js';
import { listingMedia, listings } from '../estate.schema.js';

type Furnishing = NonNullable<(typeof listings.furnishing.enumValues)[number]>;
export type PossessionStatus = 'ready' | 'under_construction';

/** Places one search may name. More turns a search into a whole city. */
const MAX_PLACES = 3;

export interface ListingSearch {
  /** Exact counts; 0 is a 1 RK, 4 means four or more. */
  bedrooms?: number[];
  /** YYYY-MM-DD. Listings with no date count as available. */
  availableBy?: string;
  city?: string;
  furnishing?: Furnishing[];
  listedBy?: 'owner';
  /** A listing with room for both kinds of vehicle matches either. */
  parking?: 'two_wheeler' | 'four_wheeler';
  possession?: PossessionStatus;
  verified?: boolean;
  limit?: number;
  /** Integer paise, matched against whichever price the listing carries. */
  maxPricePaise?: number;
  minPricePaise?: number;
  /** Any of these. A tab is several types: commercial is offices, shops and warehouses. */
  propertyType?: (typeof listings.propertyType.enumValues)[number][];
  purpose?: 'sale' | 'rent';
  /** Free text. Commas separate up to three places, any of which may match. */
  q?: string;
  sort?: 'recent' | 'price_low_high' | 'price_high_low';
}

/** What a poster may say about a property beyond the basics. All optional. */
export interface ListingDetails {
  amenities?: string[];
  availableFrom?: string;
  balconies?: number;
  bathrooms?: number;
  bedrooms?: number;
  builtUpAreaSqft?: number;
  carpetAreaSqft?: number;
  facing?: string;
  furnishing?: Furnishing;
  isPriceNegotiable?: boolean;
  maintenancePaise?: number;
  parking?: string;
  plotAreaSqft?: number;
  possessionStatus?: PossessionStatus;
  propertyAgeYears?: number;
  propertyFloor?: number;
  securityDepositPaise?: number;
  totalFloors?: number;
}

/** What a poster may correct after posting. Every field optional. */
export interface ListingEdit extends ListingDetails {
  city?: string;
  description?: string;
  localityPublic?: string;
  monthlyRentPaise?: number;
  pincode?: string;
  propertyType?: (typeof listings.propertyType.enumValues)[number];
  salePricePaise?: number;
  state?: string;
  title?: string;
}

export interface NewListing extends ListingDetails {
  city: string;
  description?: string;
  localityPublic: string;
  monthlyRentPaise?: number;
  pincode?: string;
  postedByUserId: string;
  propertyType: (typeof listings.propertyType.enumValues)[number];
  purpose: 'sale' | 'rent';
  relationship: (typeof listings.relationship.enumValues)[number];
  referralCode?: string;
  salePricePaise?: number;
  state: string;
  title: string;
}

/** Why an award was not paid. Mirrors the reasons the database enforces. */
export type AwardRejection =
  | 'no_referral_code'
  | 'unknown_code'
  | 'agent_not_approved'
  | 'agent_removed'
  | 'self_referral'
  | 'already_awarded';

export type AwardOutcome =
  | { agentCode: string; paid: true; points: number }
  | { paid: false; reason: AwardRejection };

/**
 * The only columns a stranger may see.
 *
 * Shared by search and by the single-listing read so the two can never drift
 * into exposing different fields. Deliberately absent: postedByUserId,
 * exactAddressPrivate, referralCode and anything else that identifies the
 * seller or locates the property precisely.
 */
export const SELECT_PUBLIC = {
  id: listings.id,
  listingCode: listings.listingCode,
  title: listings.title,
  description: listings.description,
  purpose: listings.purpose,
  propertyType: listings.propertyType,
  localityPublic: listings.localityPublic,
  city: listings.city,
  state: listings.state,
  pincode: listings.pincode,
  bedrooms: listings.bedrooms,
  bathrooms: listings.bathrooms,
  balconies: listings.balconies,
  builtUpAreaSqft: listings.builtUpAreaSqft,
  carpetAreaSqft: listings.carpetAreaSqft,
  plotAreaSqft: listings.plotAreaSqft,
  furnishing: listings.furnishing,
  propertyAgeYears: listings.propertyAgeYears,
  totalFloors: listings.totalFloors,
  propertyFloor: listings.propertyFloor,
  facing: listings.facing,
  parking: listings.parking,
  amenities: listings.amenities,
  salePricePaise: listings.salePricePaise,
  monthlyRentPaise: listings.monthlyRentPaise,
  maintenancePaise: listings.maintenancePaise,
  securityDepositPaise: listings.securityDepositPaise,
  isPriceNegotiable: listings.isPriceNegotiable,
  availableFrom: listings.availableFrom,
  possessionStatus: listings.possessionStatus,
  // Owner, agent or builder — read as a category, never as who posted it.
  relationship: listings.relationship,
  isVerified: listings.isVerified,
  // Published or unavailable — the detail page reads this to say whether the
  // property is still going. Search never asks: it selects published only.
  status: listings.status,
  publishedAt: listings.publishedAt,
  // The cover photo, chosen by a partial unique index so a listing can only
  // ever have one. Left-joined, so a listing with no photos still appears.
  coverImageUrl: listingMedia.url,
};

export const COVER_PHOTO_JOIN = and(
  eq(listingMedia.isCover, true),
  eq(listingMedia.kind, 'photo'),
);

const SELECT_LISTING = {
  id: listings.id,
  isVerified: listings.isVerified,
  listingCode: listings.listingCode,
  title: listings.title,
  purpose: listings.purpose,
  propertyType: listings.propertyType,
  status: listings.status,
  localityPublic: listings.localityPublic,
  city: listings.city,
  state: listings.state,
  pincode: listings.pincode,
  salePricePaise: listings.salePricePaise,
  monthlyRentPaise: listings.monthlyRentPaise,
  referralCode: listings.referralCode,
  reviewerFeedback: listings.reviewerFeedback,
  createdAt: listings.createdAt,
  postedByUserId: listings.postedByUserId,
  reviewedAt: listings.reviewedAt,
};

export class EstateRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async create(input: NewListing) {
    const [row] = await this.database
      .insert(listings)
      .values({
        title: input.title,
        description: input.description ?? '',
        purpose: input.purpose,
        propertyType: input.propertyType,
        localityPublic: input.localityPublic,
        city: input.city,
        state: input.state,
        pincode: input.pincode,
        postedByUserId: input.postedByUserId,
        relationship: input.relationship,
        referralCode: input.referralCode,
        // Generated here rather than by the client: a caller-supplied code
        // could collide with, or impersonate, an existing listing.
        listingCode: `PROP-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`,
        // Live immediately — sellers should not wait on a queue to be visible.
        // `reviewedAt` staying null is what marks it as not yet checked, so no
        // extra column is needed to tell "live" from "live and reviewed".
        status: 'published',
        publishedAt: new Date(),
        // The columns are bigint-mode, so drizzle wants a BigInt rather than a
        // string. Money stays integer paise either way.
        salePricePaise:
          input.salePricePaise === undefined ? undefined : BigInt(input.salePricePaise),
        monthlyRentPaise:
          input.monthlyRentPaise === undefined ? undefined : BigInt(input.monthlyRentPaise),
        maintenancePaise:
          input.maintenancePaise === undefined ? undefined : BigInt(input.maintenancePaise),
        securityDepositPaise:
          input.securityDepositPaise === undefined ? undefined : BigInt(input.securityDepositPaise),
        bedrooms: input.bedrooms,
        bathrooms: input.bathrooms,
        balconies: input.balconies,
        builtUpAreaSqft: input.builtUpAreaSqft,
        carpetAreaSqft: input.carpetAreaSqft,
        plotAreaSqft: input.plotAreaSqft,
        furnishing: input.furnishing,
        propertyAgeYears: input.propertyAgeYears,
        totalFloors: input.totalFloors,
        propertyFloor: input.propertyFloor,
        facing: input.facing,
        parking: input.parking,
        amenities: input.amenities,
        isPriceNegotiable: input.isPriceNegotiable,
        availableFrom: input.availableFrom,
        possessionStatus: input.possessionStatus,
      })
      .returning(SELECT_LISTING);

    if (!row) throw new Error('Listing insert returned no row');
    return row;
  }

  /**
   * Published listings, for the public marketplace.
   *
   * The selected columns are the whole security story here. This is the one
   * query in the module that answers an unauthenticated stranger, so it must
   * never reach for exactAddressPrivate, postedByUserId or anything that
   * identifies the seller — a public browse endpoint that leaks a home address
   * is worse than no browse endpoint.
   */
  async searchPublished(filters: ListingSearch) {
    // Sale and rent listings price in different columns, so both the filter
    // and the ordering have to coalesce them — otherwise every rental looks
    // free and falls into every budget band.
    const price = sql`coalesce(${listings.salePricePaise}, ${listings.monthlyRentPaise})`;

    const where = and(
      eq(listings.status, 'published'),
      /**
       * A place matches on what the seller typed OR on the district its
       * pincode belongs to.
       *
       * The location picker offers districts from the India Post dataset, and
       * a seller types the city they live in. "Hubballi" is a city inside
       * "Dharwad" district, so a buyer choosing Dharwad found nothing — eight
       * live listings, all invisible. Matching both readings is what makes the
       * picker and the listings agree without forcing either to lie.
       */
      filters.city
        ? or(
            ilike(listings.city, filters.city),
            sql`exists (
              select 1 from geo.pincodes gp
              where gp.pincode = ${listings.pincode} and gp.district ilike ${filters.city}
            )`,
          )
        : undefined,
      filters.purpose ? eq(listings.purpose, filters.purpose) : undefined,
      filters.propertyType?.length ? inArray(listings.propertyType, filters.propertyType) : undefined,
      textMatch(filters.q),
      filters.minPricePaise === undefined ? undefined : sql`${price} >= ${filters.minPricePaise}`,
      filters.maxPricePaise === undefined ? undefined : sql`${price} <= ${filters.maxPricePaise}`,
      bedroomsMatch(filters.bedrooms),
      filters.furnishing?.length ? inArray(listings.furnishing, filters.furnishing) : undefined,
      filters.possession ? eq(listings.possessionStatus, filters.possession) : undefined,
      filters.parking ? inArray(listings.parking, [filters.parking, 'both']) : undefined,
      filters.listedBy === 'owner' ? eq(listings.relationship, 'owner') : undefined,
      filters.verified ? eq(listings.isVerified, true) : undefined,
      // No date given means the poster did not restrict it — treated as
      // available rather than hidden from every "available now" search.
      filters.availableBy
        ? or(isNull(listings.availableFrom), lte(listings.availableFrom, filters.availableBy))
        : undefined,
    );

    const orderBy =
      filters.sort === 'price_low_high'
        ? asc(price)
        : filters.sort === 'price_high_low'
          ? desc(price)
          : desc(listings.publishedAt);

    const [rows, [totals]] = await Promise.all([
      this.database
        .select(SELECT_PUBLIC)
        .from(listings)
        .leftJoin(listingMedia, and(eq(listingMedia.listingId, listings.id), COVER_PHOTO_JOIN))
        .where(where)
        .orderBy(orderBy)
        .limit(Math.min(filters.limit ?? 24, 60)),
      this.database.select({ value: count() }).from(listings).where(where),
    ]);

    return { rows, total: totals?.value ?? 0 };
  }

  /**
   * One published listing, by code, in the same public shape as search.
   *
   * A taken-down or still-unpublished listing simply is not found, which is
   * also why this filters on status rather than letting the caller decide:
   * a 404 does not confirm that a hidden listing exists.
   */
  async findPublishedByCode(listingCode: string) {
    const [row] = await this.database
      .select(SELECT_PUBLIC)
      .from(listings)
      .leftJoin(listingMedia, and(eq(listingMedia.listingId, listings.id), COVER_PHOTO_JOIN))
      .where(
        and(
          eq(listings.listingCode, listingCode),
          // A sold listing keeps its page. It left search the moment it was
          // marked, but the URL has been shared and indexed, and a 404 there
          // tells a reader nothing about what happened.
          inArray(listings.status, ['published', 'unavailable']),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  // ── Photos ──────────────────────────────────────────────────────────────

  /** Cover first, then in the order they were added. */
  async listPhotos(listingId: string) {
    return this.database
      .select({ id: listingMedia.id, url: listingMedia.url, isCover: listingMedia.isCover })
      .from(listingMedia)
      .where(and(eq(listingMedia.listingId, listingId), eq(listingMedia.kind, 'photo')))
      .orderBy(desc(listingMedia.isCover), asc(listingMedia.sortOrder), asc(listingMedia.createdAt));
  }

  /** Who may change a listing's photos, and whether it can still be changed. */
  async findListingOwner(listingId: string) {
    const [row] = await this.database
      .select({ postedByUserId: listings.postedByUserId, status: listings.status })
      .from(listings)
      .where(eq(listings.id, listingId))
      .limit(1);

    return row ?? null;
  }

  /**
   * Adds a photo unless the listing is already full.
   *
   * The listing row is locked for the length of the insert, so two uploads
   * arriving together cannot both see 19 photos and make 21, and cannot both
   * decide they are the first and fight over the one-cover index.
   */
  async addPhoto(
    input: {
      contentType: string;
      id: string;
      listingId: string;
      sizeBytes: number;
      storageKey: string;
      url: string;
    },
    maxPhotos: number,
  ): Promise<{ added: true; isCover: boolean } | { added: false }> {
    return this.database.transaction(async (tx) => {
      await tx
        .select({ id: listings.id })
        .from(listings)
        .where(eq(listings.id, input.listingId))
        .for('update');

      const existing = await tx
        .select({ isCover: listingMedia.isCover, sortOrder: listingMedia.sortOrder })
        .from(listingMedia)
        .where(and(eq(listingMedia.listingId, input.listingId), eq(listingMedia.kind, 'photo')));

      if (existing.length >= maxPhotos) return { added: false };

      const isCover = !existing.some((photo) => photo.isCover);
      const sortOrder = existing.reduce((highest, photo) => Math.max(highest, photo.sortOrder), -1) + 1;

      await tx.insert(listingMedia).values({ ...input, kind: 'photo', isCover, sortOrder });

      return { added: true, isCover };
    });
  }

  /** False when the photo is not on this listing. */
  async setCoverPhoto(listingId: string, photoId: string): Promise<boolean> {
    return this.database.transaction(async (tx) => {
      const [photo] = await tx
        .select({ id: listingMedia.id })
        .from(listingMedia)
        .where(onListing(listingId, photoId));
      if (!photo) return false;

      // Unset first: the partial unique index allows one cover at a time,
      // even for the instant between the two updates.
      await tx
        .update(listingMedia)
        .set({ isCover: false })
        .where(and(eq(listingMedia.listingId, listingId), eq(listingMedia.isCover, true)));
      await tx.update(listingMedia).set({ isCover: true }).where(eq(listingMedia.id, photoId));
      return true;
    });
  }

  /**
   * Deletes the row and hands back where its bytes are, for the caller to
   * delete. If the cover went, the next photo in order becomes the cover —
   * a listing with photos never shows none.
   */
  async removePhoto(listingId: string, photoId: string) {
    return this.database.transaction(async (tx) => {
      const [removed] = await tx
        .delete(listingMedia)
        .where(onListing(listingId, photoId))
        .returning({ storageKey: listingMedia.storageKey, isCover: listingMedia.isCover });
      if (!removed) return null;

      if (removed.isCover) {
        const [next] = await tx
          .select({ id: listingMedia.id })
          .from(listingMedia)
          .where(and(eq(listingMedia.listingId, listingId), eq(listingMedia.kind, 'photo')))
          .orderBy(asc(listingMedia.sortOrder), asc(listingMedia.createdAt))
          .limit(1);
        if (next) {
          await tx.update(listingMedia).set({ isCover: true }).where(eq(listingMedia.id, next.id));
        }
      }

      return { storageKey: removed.storageKey };
    });
  }

  /** Everything needed to decide whether to serve a photo, and what to serve. */
  async findPhotoFile(photoId: string) {
    const [row] = await this.database
      .select({
        storageKey: listingMedia.storageKey,
        listingStatus: listings.status,
        postedByUserId: listings.postedByUserId,
      })
      .from(listingMedia)
      .innerJoin(listings, eq(listings.id, listingMedia.listingId))
      .where(and(eq(listingMedia.id, photoId), eq(listingMedia.kind, 'photo')))
      .limit(1);

    return row ?? null;
  }

  /**
   * One of the caller's own listings, with the fields an edit is checked
   * against.
   *
   * An edit arrives as a patch, so "is the carpet area smaller than the
   * built-up area" can only be answered against the merged result — which
   * means reading what is stored before writing over it.
   */
  async findOwned(listingId: string, userId: string) {
    const [row] = await this.database
      .select({
        id: listings.id,
        status: listings.status,
        purpose: listings.purpose,
        salePricePaise: listings.salePricePaise,
        monthlyRentPaise: listings.monthlyRentPaise,
        builtUpAreaSqft: listings.builtUpAreaSqft,
        carpetAreaSqft: listings.carpetAreaSqft,
        propertyFloor: listings.propertyFloor,
        totalFloors: listings.totalFloors,
      })
      .from(listings)
      .where(and(eq(listings.id, listingId), eq(listings.postedByUserId, userId)))
      .limit(1);

    return row ?? null;
  }

  /**
   * The poster's own correction.
   *
   * `reviewedAt` is cleared, which puts an already-reviewed listing back in the
   * moderation queue: a reviewer approved the words they read, not the
   * listing's name, so a listing edited afterwards has not been reviewed. The
   * referral award is paid at most once per listing, so this cannot pay twice.
   */
  async updateOwned(listingId: string, userId: string, patch: ListingEdit) {
    const paise = (value: number | undefined) =>
      value === undefined ? undefined : BigInt(value);

    const [row] = await this.database
      .update(listings)
      .set({
        title: patch.title,
        description: patch.description,
        propertyType: patch.propertyType,
        localityPublic: patch.localityPublic,
        city: patch.city,
        state: patch.state,
        pincode: patch.pincode,
        salePricePaise: paise(patch.salePricePaise),
        monthlyRentPaise: paise(patch.monthlyRentPaise),
        maintenancePaise: paise(patch.maintenancePaise),
        securityDepositPaise: paise(patch.securityDepositPaise),
        bedrooms: patch.bedrooms,
        bathrooms: patch.bathrooms,
        balconies: patch.balconies,
        builtUpAreaSqft: patch.builtUpAreaSqft,
        carpetAreaSqft: patch.carpetAreaSqft,
        plotAreaSqft: patch.plotAreaSqft,
        furnishing: patch.furnishing,
        propertyAgeYears: patch.propertyAgeYears,
        totalFloors: patch.totalFloors,
        propertyFloor: patch.propertyFloor,
        facing: patch.facing,
        parking: patch.parking,
        amenities: patch.amenities,
        isPriceNegotiable: patch.isPriceNegotiable,
        availableFrom: patch.availableFrom,
        possessionStatus: patch.possessionStatus,
        reviewedAt: null,
        updatedAt: new Date(),
      })
      .where(and(eq(listings.id, listingId), eq(listings.postedByUserId, userId)))
      .returning(SELECT_LISTING);

    return row ?? null;
  }

  /**
   * Sold or rented, and back again.
   *
   * One state for both words: which one a buyer reads comes from the listing's
   * purpose. `publishedAt` is left as it was — the listing was published then,
   * and a relist is not a new publication.
   */
  async setAvailability(listingId: string, userId: string, isAvailable: boolean) {
    const [row] = await this.database
      .update(listings)
      .set({ status: isAvailable ? 'published' : 'unavailable', updatedAt: new Date() })
      .where(and(eq(listings.id, listingId), eq(listings.postedByUserId, userId)))
      .returning(SELECT_LISTING);

    return row ?? null;
  }

  async listForUser(userId: string, limit = 100) {
    return this.database
      .select(SELECT_LISTING)
      .from(listings)
      .where(eq(listings.postedByUserId, userId))
      .orderBy(desc(listings.createdAt))
      .limit(limit);
  }

  /**
   * Listings that are live but have not been reviewed yet.
   *
   * Post-moderation: nothing here is waiting for permission to be seen. The
   * queue exists so bad listings can be taken down and so the referral award
   * has a checkpoint that cannot be farmed by simply posting.
   */
  async listAwaitingReview(limit = 100) {
    return this.database
      .select(SELECT_LISTING)
      .from(listings)
      .where(and(eq(listings.status, 'published'), isNull(listings.reviewedAt)))
      .orderBy(asc(listings.createdAt))
      .limit(limit);
  }

  async findAwaitingReview(id: string) {
    const [row] = await this.database
      .select(SELECT_LISTING)
      .from(listings)
      .where(
        and(eq(listings.id, id), eq(listings.status, 'published'), isNull(listings.reviewedAt)),
      )
      .limit(1);

    return row ?? null;
  }

  /**
   * Records the review outcome.
   *
   * Keeping a listing leaves it published and simply stamps it reviewed.
   * Rejecting takes a live listing down, which is the real difference from a
   * pre-publish gate: this removes something the public could already see.
   */
  async setModerationResult(
    id: string,
    status: 'published' | 'rejected',
    reviewedBy: string,
    reviewerFeedback: string | undefined,
    /** Runs in this transaction once the decision is recorded. */
    alsoInTransaction?: (
      tx: Executor,
      reviewed: { postedByUserId: string; listingCode: string; title: string; reviewerFeedback: string | null },
    ) => Promise<void>,
  ) {
    return this.database.transaction(async (tx) => {
      const [row] = await tx
        .update(listings)
        .set({
          status,
          reviewedBy,
          reviewerFeedback,
          reviewedAt: new Date(),
        })
        .where(eq(listings.id, id))
        .returning(SELECT_LISTING);

      if (row === undefined) return null;
      if (alsoInTransaction) {
        await alsoInTransaction(tx, {
          postedByUserId: row.postedByUserId,
          listingCode: row.listingCode,
          title: row.title,
          reviewerFeedback: row.reviewerFeedback ?? null,
        });
      }
      return row;
    });
  }

  /**
   * Credits the referring agent for an approved listing.
   *
   * Almost every rule here is enforced by the database, not by this method: a
   * unique index allows one award per listing, a trigger rejects self-referral
   * and an unapproved or removed agent, and another pins the amount to the
   * configured rate. So the safe implementation is to attempt the insert and
   * translate whatever the database says — checking first and inserting after
   * would leave a race between the two.
   */
  async awardForApprovedListing(
    listingId: string,
    referralCode: string | null,
    postedByUserId: string,
  ): Promise<AwardOutcome> {
    if (!referralCode) return { paid: false, reason: 'no_referral_code' };

    const [agent] = await this.database
      .select({ isApproved: agents.isApproved, isRemoved: agents.isRemoved })
      .from(agents)
      .where(eq(agents.code, referralCode))
      .limit(1);

    if (!agent) return { paid: false, reason: 'unknown_code' };

    const [config] = await this.database
      .select({ points: settings.pointsPerApprovedListing })
      .from(settings)
      .limit(1);

    const points = config?.points ?? 400;

    try {
      await this.database.insert(ledgerEntries).values({
        agentCode: referralCode,
        entryType: 'earn',
        points,
        listingId,
        listingKind: 'property',
        referredUserId: postedByUserId,
        note: 'Approved listing',
      });

      return { agentCode: referralCode, paid: true, points };
    } catch (error) {
      return { paid: false, reason: classifyAwardFailure(error) };
    }
  }
}

/** "2,3" is two or three bedrooms; 4 stands for four or more. */
/** Whitefield, Marathahalli → either place, in the title or the locality. Three at most. */
function textMatch(q: string | undefined) {
  const terms = (q ?? '')
    .split(',')
    .map((term) => term.trim())
    .filter(Boolean)
    .slice(0, MAX_PLACES);
  if (!terms.length) return undefined;

  return or(
    ...terms.flatMap((term) => [
      ilike(listings.title, `%${term}%`),
      ilike(listings.localityPublic, `%${term}%`),
    ]),
  );
}

function bedroomsMatch(wanted: number[] | undefined) {
  if (!wanted?.length) return undefined;

  const exact = wanted.filter((count) => count < 4);
  return or(
    exact.length ? inArray(listings.bedrooms, exact) : undefined,
    wanted.includes(4) ? gte(listings.bedrooms, 4) : undefined,
  );
}

/** A photo, but only if it belongs to this listing — ids are not trusted alone. */
function onListing(listingId: string, photoId: string) {
  return and(
    eq(listingMedia.id, photoId),
    eq(listingMedia.listingId, listingId),
    eq(listingMedia.kind, 'photo'),
  );
}

/**
 * Maps the database's refusal onto the reason the UI shows.
 *
 * Walks the cause chain: drizzle wraps the driver error, so `message` is only
 * "Failed query: insert into ..." and the trigger's actual complaint — the part
 * that says WHY — sits on `cause`. Reading just the top message classified
 * every rejection as unknown and turned a correct refusal into a 500.
 */
function classifyAwardFailure(error: unknown): AwardRejection {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; current instanceof Error && depth < 5; depth += 1) {
    parts.push(current.message);
    current = (current as { cause?: unknown }).cause;
  }
  const message = parts.join(' | ') || String(error);

  if (/duplicate key|ledger_one_award_per_listing/i.test(message)) return 'already_awarded';
  if (/own listing/i.test(message)) return 'self_referral';
  if (/is removed/i.test(message)) return 'agent_removed';
  if (/not approved/i.test(message)) return 'agent_not_approved';

  throw error instanceof Error ? error : new Error(message);
}
