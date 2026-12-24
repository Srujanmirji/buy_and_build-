import type { Executor } from '../notifications/notifications.repository.js';
import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, not, or, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { searchWords } from '../../platform/database/search-words.js';
import {
  brands,
  categories,
  offers,
  productGroups,
  sellerPicks,
  skus,
  subcategories,
} from '../catalogue/catalogue.schema.js';
import { DEMO_SKU_PREFIX } from '../catalogue/demo-products.js';
import {
  sellerApplicationDocuments,
  sellerApplications,
  sellerPincodes,
  sellers,
  users,
} from '../identity/identity.schema.js';
import { requireActiveAccount } from '../identity/account-lock.js';
import { lockApplicant } from '../identity/lock-applicant.js';
import { queueFileDeletion } from '../files/file-deletions.js';
import { storedListing, type ApplicationListing, type ListedOffer } from './application-listing.js';

/** What a seller may sell: every live product but the demo ones. */
const SELLABLE = and(eq(skus.isActive, true), not(ilike(skus.skuCode, `${DEMO_SKU_PREFIX}%`)))!;

export interface SellerProductFilter {
  q: string;
  category: string | null;
  /** A sub-category or a type inside one. */
  subcategory: string | null;
  mineOnly: boolean;
  /** Of his own: those still needing a price, or marked out of stock. */
  needs: 'price' | 'stock' | null;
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
   * Opens an application before it is sent, so a scan has something to belong
   * to. An account that already has one gets it back unchanged.
   */
  async startDraft(input: { userId: string; referenceNumber: string }) {
    return this.database.transaction(async (tx) => {
      // Their account was deleted while this was on its way: keep none of it.
      await requireActiveAccount(tx, input.userId);
      await tx
        .insert(sellerApplications)
        .values(input)
        .onConflictDoNothing({ target: sellerApplications.userId });
      const [row] = await tx
        .select()
        .from(sellerApplications)
        .where(eq(sellerApplications.userId, input.userId));

      return row!;
    });
  }

  /**
   * One application per account, replaced if resubmitted.
   *
   * Someone who was rejected and fixes their details should not have to
   * create a second account, and two live applications from one person is not
   * a state anybody wants to review.
   */
  async submit(input: NewSellerApplication) {
    return this.database.transaction(async (tx) => {
      // Their account was deleted while this was on its way: keep none of it.
      await requireActiveAccount(tx, input.userId);
      const [row] = await tx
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
    });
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
  async saveDocument({
    userId,
    ...input
  }: {
    /** Whose application it is. */
    userId: string;
    applicationId: string;
    kind: string;
    storageKey: string;
    contentType: string;
    sizeBytes: number;
    originalName: string;
  }) {
    return this.database.transaction(async (tx) => {
      // Their account was deleted during the upload: its scans are already swept.
      await requireActiveAccount(tx, userId);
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

      await queueFileDeletion(tx, [previous?.storageKey ?? null]);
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
    return this.database.transaction(async (tx) => {
      const [row] = await tx
        .delete(sellerApplicationDocuments)
        .where(eq(sellerApplicationDocuments.id, id))
        .returning({ storageKey: sellerApplicationDocuments.storageKey });
      await queueFileDeletion(tx, [row?.storageKey ?? null]);

      return row?.storageKey ?? null;
    });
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
    /** Runs in this transaction once the decision is recorded, unless the applicant deleted their account. */
    alsoInTransaction?: (
      tx: Executor,
      reviewed: { userId: string; referenceNumber: string; reviewerFeedback: string | null },
    ) => Promise<void>,
  ) {
    return this.database.transaction(async (tx) => {
      const [application] = await tx
        .select({ userId: sellerApplications.userId })
        .from(sellerApplications)
        .where(eq(sellerApplications.id, input.id));
      if (application === undefined) return null;
      const { canBeTold } = await lockApplicant(tx, application.userId, input.status);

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
      if (alsoInTransaction && canBeTold) await alsoInTransaction(tx, row);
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
      (await tx.select({ id: skus.id }).from(skus).where(and(inArray(skus.id, skuIds), SELLABLE))).map((sku) => sku.id),
    );
    const chosen = listing.offers.filter((offer) => live.has(offer.skuId));
    const offerRows = pricedRows(seller.id, chosen);
    if (offerRows.length > 0) {
      await tx.insert(offers).values(offerRows).onConflictDoNothing();
    }
    await this.pick(tx, seller.id, chosen.filter((offer) => offer.pricePaise === null).map((offer) => offer.skuId));
  }

  /** Keeps products chosen without a price, except any he already sells. */
  private async pick(tx: Executor, sellerId: string, skuIds: string[]) {
    if (skuIds.length === 0) return;
    const sold = new Set(
      (
        await tx
          .select({ skuId: offers.skuId })
          .from(offers)
          .where(and(eq(offers.sellerId, sellerId), inArray(offers.skuId, skuIds), eq(offers.isActive, true)))
      ).map((row) => row.skuId),
    );
    const rows = skuIds.filter((skuId) => !sold.has(skuId)).map((skuId) => ({ sellerId, skuId }));
    if (rows.length > 0) await tx.insert(sellerPicks).values(rows).onConflictDoNothing();
  }

  /**
   * Many of a seller's products at once: priced ones go on sale or change,
   * unpriced ones are kept for later. Each keeps the minimum order it had.
   */
  async saveProducts(sellerId: string, listed: ListedOffer[]) {
    await this.database.transaction(async (tx) => {
      const rows = pricedRows(sellerId, listed);
      if (rows.length > 0) {
        await tx
          .insert(offers)
          .values(rows)
          .onConflictDoUpdate({
            target: [offers.skuId, offers.sellerId],
            set: {
              pricePaise: sql`excluded.price_paise`,
              // An MRP below the new price would read as a markup.
              mrpPaise: sql`case when ${offers.mrpPaise} >= excluded.price_paise then ${offers.mrpPaise} end`,
              inStock: sql`excluded.in_stock`,
              stockQty: sql`excluded.stock_qty`,
              dispatchDays: sql`excluded.dispatch_days`,
              isActive: true,
              updatedAt: new Date(),
            },
          });
        await tx
          .delete(sellerPicks)
          .where(and(eq(sellerPicks.sellerId, sellerId), inArray(sellerPicks.skuId, rows.map((row) => row.skuId))));
      }
      await this.pick(tx, sellerId, listed.filter((offer) => offer.pricePaise === null).map((offer) => offer.skuId));
    });
  }

  /** Takes products out of his shop. The offer is switched off, not deleted: an order may point at it. */
  async removeProducts(sellerId: string, skuIds: string[]) {
    await this.database.transaction(async (tx) => {
      await tx.delete(sellerPicks).where(and(eq(sellerPicks.sellerId, sellerId), inArray(sellerPicks.skuId, skuIds)));
      await tx
        .update(offers)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(eq(offers.sellerId, sellerId), inArray(offers.skuId, skuIds)));
    });
  }

  /**
   * Every shelf with something to sell on it, three levels deep, with how many
   * products each holds. Two reads, put together here.
   */
  async listShelves() {
    const [rows, names] = await Promise.all([
      this.database
        .select({
          category: skus.category,
          categoryName: categories.name,
          subcategory: skus.subcategory,
          productType: skus.productType,
          total: count(),
        })
        .from(skus)
        .innerJoin(categories, and(eq(categories.slug, skus.category), eq(categories.isActive, true)))
        .where(SELLABLE)
        .groupBy(skus.category, categories.name, categories.sortOrder, skus.subcategory, skus.productType)
        .orderBy(asc(categories.sortOrder), asc(categories.name)),
      this.database
        .select({ slug: subcategories.slug, name: subcategories.name })
        .from(subcategories)
        .where(eq(subcategories.isActive, true))
        .orderBy(asc(subcategories.sortOrder), asc(subcategories.name)),
    ]);
    return { rows, names };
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
        brand: brands.name,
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
      .innerJoin(brands, eq(brands.slug, skus.brand))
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
    // Priced now, so no longer waiting for one.
    await this.database
      .delete(sellerPicks)
      .where(and(eq(sellerPicks.sellerId, input.sellerId), eq(sellerPicks.skuId, input.skuId)));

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
    const mine =
      sellerId === null
        ? sql`false`
        : and(eq(offers.skuId, skus.id), eq(offers.sellerId, sellerId), eq(offers.isActive, true));
    const picked =
      sellerId === null ? sql`false` : and(eq(sellerPicks.skuId, skus.id), eq(sellerPicks.sellerId, sellerId));
    const isMine = or(isNotNull(offers.id), isNotNull(sellerPicks.skuId))!;
    const needsPrice = and(isNotNull(sellerPicks.skuId), isNull(offers.id))!;
    const needsStock = eq(offers.inStock, false);

    const conditions: SQL[] = [SELLABLE];
    for (const term of searchWords(filter.q)) {
      const shelves = this.database
        .select({ slug: subcategories.slug })
        .from(subcategories)
        .where(ilike(subcategories.name, term));
      // Non-null by construction — `or` of definite conditions.
      conditions.push(
        or(
          ilike(skus.name, term),
          ilike(brands.name, term),
          ilike(productGroups.name, term),
          ilike(categories.name, term),
          ilike(skus.skuCode, term),
          inArray(skus.subcategory, shelves),
          inArray(skus.productType, shelves),
        ) as SQL,
      );
    }
    if (filter.category !== null) conditions.push(eq(skus.category, filter.category));
    if (filter.subcategory !== null) {
      conditions.push(or(eq(skus.subcategory, filter.subcategory), eq(skus.productType, filter.subcategory)) as SQL);
    }
    // "What did I list last week" — the question a returning seller actually
    // has, and the one six hundred rows makes unanswerable.
    if (filter.mineOnly || filter.needs !== null) conditions.push(isMine);
    if (filter.needs === 'price') conditions.push(needsPrice);
    if (filter.needs === 'stock') conditions.push(needsStock);

    const where = and(...conditions);

    const [items, [totals], [ownCount]] = await Promise.all([
      this.database
        .select({
          id: skus.id,
          skuCode: skus.skuCode,
          name: skus.name,
          category: skus.category,
          categoryName: categories.name,
          brand: brands.name,
          specification: skus.specification,
          imageUrl: skus.imageUrl,
          unit: skus.unit,
          gstRateBp: skus.gstRateBp,
          isMine: sql<boolean>`(${isMine})`,
          myOfferId: offers.id,
          myPricePaise: offers.pricePaise,
          myInStock: offers.inStock,
          myStockQty: offers.stockQty,
          myDispatchDays: offers.dispatchDays,
          myMinOrderQty: offers.minOrderQty,
          // Which product with options this is an option of, so the seller
          // sees "JSW Neosteel TMT · 8 mm" rather than seven near-identical names.
          groupId: skus.groupId,
          groupName: productGroups.name,
          optionNames: productGroups.optionNames,
          optionValues: skus.optionValues,
        })
        .from(skus)
        .innerJoin(categories, eq(categories.slug, skus.category))
        .innerJoin(brands, eq(brands.slug, skus.brand))
        .leftJoin(productGroups, eq(productGroups.id, skus.groupId))
        .leftJoin(offers, mine)
        .leftJoin(sellerPicks, picked)
        .where(where)
        // What he already sells first: a seller opening this is usually
        // checking or correcting, not browsing.
        // What he already sells first. Written out rather than `desc(offers.id)`
        // because Postgres sorts NULLs first on a descending order, which would
        // have put every product he does not sell at the top.
        // Within a category, a product's options sit together under its name.
        .orderBy(
          sql`(${isMine}) desc`,
          asc(skus.category),
          sql`coalesce(${productGroups.name}, ${skus.name})`,
          asc(skus.skuCode),
        )
        .limit(filter.limit)
        .offset((filter.page - 1) * filter.limit),
      this.database
        .select({ total: count() })
        .from(skus)
        .innerJoin(categories, eq(categories.slug, skus.category))
        .innerJoin(brands, eq(brands.slug, skus.brand))
        .leftJoin(productGroups, eq(productGroups.id, skus.groupId))
        .leftJoin(offers, mine)
        .leftJoin(sellerPicks, picked)
        .where(where),
      sellerId === null
        ? Promise.resolve([{ total: 0, needPrice: 0, outOfStock: 0 }])
        : this.database
            .select({
              total: count(),
              needPrice: sql<number>`count(*) filter (where ${needsPrice})`.mapWith(Number),
              outOfStock: sql<number>`count(*) filter (where ${needsStock})`.mapWith(Number),
            })
            .from(skus)
            .leftJoin(offers, mine)
            .leftJoin(sellerPicks, picked)
            .where(and(SELLABLE, isMine)),
    ]);

    return {
      items,
      total: totals?.total ?? 0,
      myOfferCount: ownCount?.total ?? 0,
      needPriceCount: ownCount?.needPrice ?? 0,
      outOfStockCount: ownCount?.outOfStock ?? 0,
    };
  }

  /** Products that exist to be sold. A seller prices these, never invents one. */
  async findProducts(skuIds: string[]) {
    if (skuIds.length === 0) return [];
    return this.database
      .select({ id: skus.id, name: skus.name, unit: skus.unit })
      .from(skus)
      .where(and(inArray(skus.id, skuIds), SELLABLE));
  }

  /**
   * Every seller, for the console.
   *
   * Carries the two counts that decide whether anything a seller lists can be
   * bought — where he delivers, and how much he has priced — so an admin
   * looking at a quiet seller can see which of the two is missing without
   * opening him up. The owner's phone is for the service to give or withhold.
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
        ownerId: users.id,
        ownerPhone: users.phone,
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
      .innerJoin(users, eq(users.id, sellers.userId))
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

  /**
   * Waiting on a decision, longest wait first, as the agent queue does. Those
   * sent back come last: nobody but the applicant can move them, and enough
   * abandoned ones would otherwise push new applications past the limit.
   * PAN is never sent out in full.
   */
  async listForReview(limit = 100) {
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
      .where(sql`${sellerApplications.status} not in ('draft', 'approved', 'rejected')`)
      .orderBy(
        sql`${sellerApplications.status} = 'more_info_required'`,
        asc(sellerApplications.submittedAt),
      )
      .limit(limit);
  }
}

/** The priced ones as rows to go on sale. */
function pricedRows(sellerId: string, listed: ListedOffer[]) {
  return listed.flatMap((offer) =>
    offer.pricePaise === null
      ? []
      : [
          {
            sellerId,
            skuId: offer.skuId,
            pricePaise: BigInt(offer.pricePaise),
            // Counting to zero is out of stock, as on the dashboard.
            inStock: offer.stockQty === null || offer.stockQty > 0,
            stockQty: offer.stockQty,
            dispatchDays: offer.dispatchDays,
            minOrderQty: 1,
            isActive: true,
          },
        ],
  );
}
