import type { Executor } from '../notifications/notifications.repository.js';
import { and, asc, count, desc, eq, ilike, inArray, isNotNull, or, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { categories, offers, productGroups, skus } from '../catalogue/catalogue.schema.js';
import {
  sellerApplicationDocuments,
  sellerApplications,
  sellerPincodes,
  sellers,
  users,
} from '../identity/identity.schema.js';
import { storedListing, type ApplicationListing } from './application-listing.js';

export interface SellerProductFilter {
  q: string;
  category: string | null;
  mineOnly: boolean;
  page: number;
  limit: number;
}

export interface NewSellerApplication {
  userId: string;
  referenceNumber: string;
  sellerTypes: string[];
  businessName: string | null;
  businessType: string | null;
  gstin: string | null;
  primaryCity: string | null;
  aadhaarLast4: string | null;
  /** Never written: PANs are sealed (identity-numbers.ts). */
  panNumber: null;
  panEnc: string | null;
  panLast4: string | null;
  bankAccountLast4: string | null;
  ifscCode: string | null;
  accountHolderName: string | null;
  wizardData: Record<string, unknown>;
  submittedAt: Date;
}

export class SellerRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async findForUser(userId: string) {
    const [row] = await this.database
      .select()
      .from(sellerApplications)
      .where(eq(sellerApplications.userId, userId))
      .limit(1);

    return row ?? null;
  }

  /**
   * One application per account, replaced if resubmitted.
   *
   * Someone who was rejected and fixes their details should not have to
   * create a second account, and two live applications from one person is not
   * a state anybody wants to review.
   */
  async submit(input: NewSellerApplication) {
    const [row] = await this.database
      .insert(sellerApplications)
      .values({ ...input, status: 'submitted' })
      .onConflictDoUpdate({
        target: sellerApplications.userId,
        set: {
          sellerTypes: input.sellerTypes,
          businessName: input.businessName,
          businessType: input.businessType,
          gstin: input.gstin,
          primaryCity: input.primaryCity,
          aadhaarLast4: input.aadhaarLast4,
          panNumber: input.panNumber,
          panEnc: input.panEnc,
          panLast4: input.panLast4,
          bankAccountLast4: input.bankAccountLast4,
          ifscCode: input.ifscCode,
          accountHolderName: input.accountHolderName,
          wizardData: input.wizardData,
          status: 'submitted',
          submittedAt: input.submittedAt,
          // A resubmission is not yet re-reviewed.
          reviewerFeedback: null,
          reviewedBy: null,
          reviewedAt: null,
          updatedAt: new Date(),
        },
      })
      .returning();

    return row;
  }

  async findById(id: string) {
    const [row] = await this.database
      .select({
        id: sellerApplications.id,
        userId: sellerApplications.userId,
        referenceNumber: sellerApplications.referenceNumber,
        status: sellerApplications.status,
        businessName: sellerApplications.businessName,
      })
      .from(sellerApplications)
      .where(eq(sellerApplications.id, id))
      .limit(1);

    return row ?? null;
  }

  async listDocuments(applicationId: string) {
    return this.database
      .select({
        id: sellerApplicationDocuments.id,
        kind: sellerApplicationDocuments.kind,
        contentType: sellerApplicationDocuments.contentType,
        sizeBytes: sellerApplicationDocuments.sizeBytes,
        originalName: sellerApplicationDocuments.originalName,
        uploadedAt: sellerApplicationDocuments.uploadedAt,
      })
      .from(sellerApplicationDocuments)
      .where(eq(sellerApplicationDocuments.applicationId, applicationId))
      .orderBy(asc(sellerApplicationDocuments.kind));
  }

  /**
   * Saves a document, returning whatever it replaced.
   *
   * The caller needs the old storage key: uploading a second PAN card replaces
   * the row, and without the key that came back the bytes would stay on disk
   * forever with nothing pointing at them.
   */
  async saveDocument(input: {
    applicationId: string;
    kind: string;
    storageKey: string;
    contentType: string;
    sizeBytes: number;
    originalName: string;
  }) {
    return this.database.transaction(async (tx) => {
      const [previous] = await tx
        .select({ storageKey: sellerApplicationDocuments.storageKey })
        .from(sellerApplicationDocuments)
        .where(
          and(
            eq(sellerApplicationDocuments.applicationId, input.applicationId),
            eq(sellerApplicationDocuments.kind, input.kind),
          ),
        )
        .limit(1);

      const [row] = await tx
        .insert(sellerApplicationDocuments)
        .values(input)
        .onConflictDoUpdate({
          target: [sellerApplicationDocuments.applicationId, sellerApplicationDocuments.kind],
          set: {
            storageKey: input.storageKey,
            contentType: input.contentType,
            sizeBytes: input.sizeBytes,
            originalName: input.originalName,
            uploadedAt: sql`now()`,
          },
        })
        .returning({
          id: sellerApplicationDocuments.id,
          kind: sellerApplicationDocuments.kind,
          contentType: sellerApplicationDocuments.contentType,
          sizeBytes: sellerApplicationDocuments.sizeBytes,
          originalName: sellerApplicationDocuments.originalName,
          uploadedAt: sellerApplicationDocuments.uploadedAt,
        });

      return { document: row, replacedKey: previous?.storageKey ?? null };
    });
  }

  /** The row plus its application, so the caller can decide who may see it. */
  async findDocument(id: string) {
    const [row] = await this.database
      .select({
        id: sellerApplicationDocuments.id,
        applicationId: sellerApplicationDocuments.applicationId,
        kind: sellerApplicationDocuments.kind,
        storageKey: sellerApplicationDocuments.storageKey,
        contentType: sellerApplicationDocuments.contentType,
        originalName: sellerApplicationDocuments.originalName,
        ownerId: sellerApplications.userId,
      })
      .from(sellerApplicationDocuments)
      .innerJoin(
        sellerApplications,
        eq(sellerApplications.id, sellerApplicationDocuments.applicationId),
      )
      .where(eq(sellerApplicationDocuments.id, id))
      .limit(1);

    return row ?? null;
  }

  async removeDocument(id: string) {
    const [row] = await this.database
      .delete(sellerApplicationDocuments)
      .where(eq(sellerApplicationDocuments.id, id))
      .returning({ storageKey: sellerApplicationDocuments.storageKey });

    return row?.storageKey ?? null;
  }

  /**
   * Records the decision, and on an approval creates the seller it grants.
   *
   * Both in one transaction: an approved application with no seller behind it
   * is an account that has been told it may sell and cannot, and the applicant
   * has no way to tell the difference from a bug.
   *
   * Creating is idempotent. An application can be approved, sent back for more
   * information, and approved again — `on conflict do nothing` against the one
   * seller per account means the second approval finds the existing seller
   * rather than failing, and does not reset a commission an admin has set.
   */
  async review(
    input: {
      id: string;
      status: 'approved' | 'rejected' | 'more_info_required';
      reviewerFeedback: string | null;
      reviewedBy: string;
    },
    /** Runs in this transaction once the decision is recorded. */
    alsoInTransaction?: (
      tx: Executor,
      reviewed: { userId: string; referenceNumber: string; reviewerFeedback: string | null },
    ) => Promise<void>,
  ) {
    return this.database.transaction(async (tx) => {
      const [row] = await tx
        .update(sellerApplications)
        .set({
          status: input.status,
          reviewerFeedback: input.reviewerFeedback,
          reviewedBy: input.reviewedBy,
          reviewedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(sellerApplications.id, input.id))
        .returning({
          id: sellerApplications.id,
          userId: sellerApplications.userId,
          referenceNumber: sellerApplications.referenceNumber,
          status: sellerApplications.status,
          reviewerFeedback: sellerApplications.reviewerFeedback,
          businessName: sellerApplications.businessName,
          gstin: sellerApplications.gstin,
          wizardData: sellerApplications.wizardData,
        });

      if (row === undefined) return null;
      if (alsoInTransaction) await alsoInTransaction(tx, row);
      if (row.status !== 'approved') return row;

      await tx
        .insert(sellers)
        .values({
          userId: row.userId,
          applicationId: row.id,
          // The application allows a null business name while it is a draft;
          // by approval there is one, and the reference number is a last
          // resort rather than a blank row in the seller list.
          businessName: row.businessName ?? row.referenceNumber,
          gstin: row.gstin,
        })
        .onConflictDoNothing({ target: sellers.userId });

      await this.putListingLive(tx, row.userId, storedListing(row.wizardData));

      return row;
    });
  }

  /**
   * The applicant's pincodes and prices, live as he is approved.
   *
   * Added, never replacing: approved a second time (after "more info"), or
   * already selling, he keeps whatever he has changed since on the dashboard.
   * Products taken off the catalogue since he applied are left out.
   */
  private async putListingLive(tx: Executor, userId: string, listing: ApplicationListing | null) {
    if (listing === null) return;

    const [seller] = await tx.select({ id: sellers.id }).from(sellers).where(eq(sellers.userId, userId));
    if (seller === undefined) return;

    if (listing.pincodes.length > 0) {
      await tx
        .insert(sellerPincodes)
        .values(listing.pincodes.map((pincode) => ({ sellerId: seller.id, pincode })))
        .onConflictDoNothing();
    }

    const skuIds = listing.offers.map((offer) => offer.skuId);
    if (skuIds.length === 0) return;
    const live = new Set(
      (
        await tx
          .select({ id: skus.id })
          .from(skus)
          .where(and(inArray(skus.id, skuIds), eq(skus.isActive, true)))
      ).map((sku) => sku.id),
    );
    const offerRows = listing.offers
      .filter((offer) => live.has(offer.skuId))
      .map((offer) => ({
        sellerId: seller.id,
        skuId: offer.skuId,
        pricePaise: BigInt(offer.pricePaise),
        // Counting to zero is out of stock, as on the dashboard.
        inStock: offer.stockQty === null || offer.stockQty > 0,
        stockQty: offer.stockQty,
        dispatchDays: offer.dispatchDays,
        minOrderQty: 1,
        isActive: true,
      }));
    if (offerRows.length > 0) {
      await tx.insert(offers).values(offerRows).onConflictDoNothing();
    }
  }

  /** The seller behind an account, if approval has granted one. */
  async findSellerForUser(userId: string) {
    const [row] = await this.database
      .select({
        id: sellers.id,
        businessName: sellers.businessName,
        status: sellers.status,
        commissionBp: sellers.commissionBp,
        deliveryFeePaise: sellers.deliveryFeePaise,
        freeAbovePaise: sellers.freeAbovePaise,
      })
      .from(sellers)
      .where(eq(sellers.userId, userId));

    return row ?? null;
  }

  async listPincodes(sellerId: string) {
    const rows = await this.database
      .select({ pincode: sellerPincodes.pincode })
      .from(sellerPincodes)
      .where(eq(sellerPincodes.sellerId, sellerId))
      .orderBy(sellerPincodes.pincode);

    return rows.map((row) => row.pincode);
  }

  /**
   * Replaces the whole set of pincodes a seller serves.
   *
   * Replace rather than add-and-remove: the seller is answering one question —
   * where can you deliver — and sending the whole answer means the two sides
   * cannot drift. In one transaction so a failed write does not leave him
   * serving nowhere.
   */
  async replacePincodes(sellerId: string, pincodes: string[]) {
    return this.database.transaction(async (tx) => {
      await tx.delete(sellerPincodes).where(eq(sellerPincodes.sellerId, sellerId));

      if (pincodes.length > 0) {
        await tx
          .insert(sellerPincodes)
          .values(pincodes.map((pincode) => ({ sellerId, pincode })));
      }

      return pincodes;
    });
  }

  /** What this seller has for sale, with the product each offer is against. */
  async listOffers(sellerId: string) {
    return this.database
      .select({
        offerId: offers.id,
        skuId: skus.id,
        skuCode: skus.skuCode,
        name: skus.name,
        brand: skus.brand,
        unit: skus.unit,
        gstRateBp: skus.gstRateBp,
        pricePaise: offers.pricePaise,
        mrpPaise: offers.mrpPaise,
        inStock: offers.inStock,
        stockQty: offers.stockQty,
        minOrderQty: offers.minOrderQty,
        dispatchDays: offers.dispatchDays,
        isActive: offers.isActive,
      })
      .from(offers)
      .innerJoin(skus, eq(skus.id, offers.skuId))
      .where(eq(offers.sellerId, sellerId))
      .orderBy(skus.category, skus.skuCode);
  }

  /**
   * The seller's terms for one product, added or changed.
   *
   * An upsert, because "one offer per seller per product" is a database rule
   * and asking the caller to know whether this is a first or a second attempt
   * only invites it to get that wrong.
   */
  async saveOffer(input: {
    sellerId: string;
    skuId: string;
    pricePaise: number;
    mrpPaise: number | null;
    inStock: boolean;
    /** Null when this seller does not count units. */
    stockQty: number | null;
    minOrderQty: number;
    /** Null when the seller has not said. */
    dispatchDays: number | null;
    isActive: boolean;
  }) {
    const [row] = await this.database
      .insert(offers)
      .values({
        sellerId: input.sellerId,
        skuId: input.skuId,
        pricePaise: BigInt(input.pricePaise),
        mrpPaise: input.mrpPaise === null ? null : BigInt(input.mrpPaise),
        inStock: input.inStock,
        stockQty: input.stockQty,
        minOrderQty: input.minOrderQty,
        dispatchDays: input.dispatchDays,
        isActive: input.isActive,
      })
      .onConflictDoUpdate({
        target: [offers.skuId, offers.sellerId],
        set: {
          pricePaise: BigInt(input.pricePaise),
          mrpPaise: input.mrpPaise === null ? null : BigInt(input.mrpPaise),
          inStock: input.inStock,
          stockQty: input.stockQty,
          minOrderQty: input.minOrderQty,
          dispatchDays: input.dispatchDays,
          isActive: input.isActive,
          updatedAt: new Date(),
        },
      })
      .returning({ id: offers.id, skuId: offers.skuId, stockQty: offers.stockQty });

    return row ?? null;
  }

  /**
   * The whole product list, for a seller deciding what to price.
   *
   * Not the public catalogue: that returns one row per *offer* and hides any
   * product nobody stocks yet — which is precisely the product a new seller
   * most wants to be the first to sell.
   */
  async listProducts(sellerId: string | null, filter: SellerProductFilter) {
    /**
     * This seller's own offer on each product, if he has one.
     *
     * A left join scoped to him, so a product priced by four other sellers
     * still comes back once, unpriced, from his point of view. Joining on the
     * product alone would repeat it per rival and show him somebody else's
     * price as his own.
     */
    // No seller yet (an applicant choosing what to sell): nothing is his.
    const mine = sellerId === null ? sql`false` : and(eq(offers.skuId, skus.id), eq(offers.sellerId, sellerId));

    const conditions: SQL[] = [eq(skus.isActive, true)];
    if (filter.q !== '') {
      const term = `%${filter.q}%`;
      // Non-null by construction — `or` of three definite conditions.
      conditions.push(
        or(ilike(skus.name, term), ilike(skus.brand, term), ilike(skus.skuCode, term)) as SQL,
      );
    }
    if (filter.category !== null) conditions.push(eq(skus.category, filter.category));
    // "What did I list last week" — the question a returning seller actually
    // has, and the one six hundred rows makes unanswerable.
    if (filter.mineOnly) conditions.push(isNotNull(offers.id));

    const where = and(...conditions);

    const [items, [totals], [ownCount]] = await Promise.all([
      this.database
        .select({
          id: skus.id,
          skuCode: skus.skuCode,
          name: skus.name,
          category: skus.category,
          categoryName: categories.name,
          brand: skus.brand,
          specification: skus.specification,
          unit: skus.unit,
          gstRateBp: skus.gstRateBp,
          myOfferId: offers.id,
          myPricePaise: offers.pricePaise,
          myInStock: offers.inStock,
          myStockQty: offers.stockQty,
          myDispatchDays: offers.dispatchDays,
          // Which product with options this is an option of, so the seller
          // sees "JSW Neosteel TMT · 8 mm" rather than seven near-identical names.
          groupId: skus.groupId,
          groupName: productGroups.name,
          optionNames: productGroups.optionNames,
          optionValues: skus.optionValues,
        })
        .from(skus)
        .innerJoin(categories, eq(categories.slug, skus.category))
        .leftJoin(productGroups, eq(productGroups.id, skus.groupId))
        .leftJoin(offers, mine)
        .where(where)
        // What he already sells first: a seller opening this is usually
        // checking or correcting, not browsing.
        // What he already sells first. Written out rather than `desc(offers.id)`
        // because Postgres sorts NULLs first on a descending order, which would
        // have put every product he does not sell at the top.
        // Within a category, a product's options sit together under its name.
        .orderBy(
          sql`(${offers.id} is not null) desc`,
          asc(skus.category),
          sql`coalesce(${productGroups.name}, ${skus.name})`,
          asc(skus.skuCode),
        )
        .limit(filter.limit)
        .offset((filter.page - 1) * filter.limit),
      this.database
        .select({ total: count() })
        .from(skus)
        .leftJoin(offers, mine)
        .where(where),
      sellerId === null
        ? Promise.resolve([{ total: 0 }])
        : this.database
            .select({ total: count() })
            .from(offers)
            .where(and(eq(offers.sellerId, sellerId), eq(offers.isActive, true))),
    ]);

    return {
      items,
      total: totals?.total ?? 0,
      myOfferCount: ownCount?.total ?? 0,
    };
  }

  /** Products that exist to be sold. A seller prices these, never invents one. */
  async findProducts(skuIds: string[]) {
    if (skuIds.length === 0) return [];
    return this.database
      .select({ id: skus.id, name: skus.name, unit: skus.unit })
      .from(skus)
      .where(and(inArray(skus.id, skuIds), eq(skus.isActive, true)));
  }

  /**
   * Every seller, for the console.
   *
   * Carries the two counts that decide whether anything a seller lists can be
   * bought — where he delivers, and how much he has priced — so an admin
   * looking at a quiet seller can see which of the two is missing without
   * opening him up.
   */
  async listSellers() {
    return this.database
      .select({
        id: sellers.id,
        businessName: sellers.businessName,
        gstin: sellers.gstin,
        status: sellers.status,
        commissionBp: sellers.commissionBp,
        createdAt: sellers.createdAt,
        pincodeCount: this.database.$count(
          sellerPincodes,
          eq(sellerPincodes.sellerId, sellers.id),
        ),
        offerCount: this.database.$count(
          offers,
          and(eq(offers.sellerId, sellers.id), eq(offers.isActive, true)),
        ),
      })
      .from(sellers)
      .orderBy(desc(sellers.createdAt));
  }

  /**
   * What this seller charges to deliver.
   *
   * Both nullable together: null is "use the platform's rates", and zero is
   * "I deliver free". Different answers, so the caller must be able to say
   * either, and neither may stand in for the other.
   */
  async setDeliveryTerms(
    sellerId: string,
    input: { deliveryFeePaise: number | null; freeAbovePaise: number | null },
  ) {
    const [row] = await this.database
      .update(sellers)
      .set({
        deliveryFeePaise:
          input.deliveryFeePaise === null ? null : BigInt(input.deliveryFeePaise),
        freeAbovePaise: input.freeAbovePaise === null ? null : BigInt(input.freeAbovePaise),
        updatedAt: new Date(),
      })
      .where(eq(sellers.id, sellerId))
      .returning({
        deliveryFeePaise: sellers.deliveryFeePaise,
        freeAbovePaise: sellers.freeAbovePaise,
      });

    return row ?? null;
  }

  /** An admin naming what the platform keeps from this seller. */
  async setCommission(sellerId: string, commissionBp: number) {
    const [row] = await this.database
      .update(sellers)
      .set({ commissionBp, updatedAt: new Date() })
      .where(eq(sellers.id, sellerId))
      .returning({
        id: sellers.id,
        businessName: sellers.businessName,
        commissionBp: sellers.commissionBp,
      });

    return row ?? null;
  }

  /** Suspends or reactivates a seller's ability to trade. */
  async setStatus(sellerId: string, status: 'active' | 'suspended') {
    const [row] = await this.database
      .update(sellers)
      .set({ status, updatedAt: new Date() })
      .where(eq(sellers.id, sellerId))
      .returning({
        id: sellers.id,
        businessName: sellers.businessName,
        status: sellers.status,
      });

    return row ?? null;
  }

  /** For the admin queue. PAN is never sent out in full. */
  async listForReview(limit = 50) {
    return this.database
      .select({
        id: sellerApplications.id,
        referenceNumber: sellerApplications.referenceNumber,
        status: sellerApplications.status,
        sellerTypes: sellerApplications.sellerTypes,
        businessName: sellerApplications.businessName,
        businessType: sellerApplications.businessType,
        gstin: sellerApplications.gstin,
        primaryCity: sellerApplications.primaryCity,
        aadhaarLast4: sellerApplications.aadhaarLast4,
        bankAccountLast4: sellerApplications.bankAccountLast4,
        submittedAt: sellerApplications.submittedAt,
        wizardData: sellerApplications.wizardData,
        applicantName: users.fullName,
        applicantPhone: users.phone,
      })
      .from(sellerApplications)
      .innerJoin(users, eq(users.id, sellerApplications.userId))
      .orderBy(desc(sellerApplications.submittedAt))
      .limit(limit);
  }
}
