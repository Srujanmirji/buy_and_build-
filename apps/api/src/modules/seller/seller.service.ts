import type { StaffRole } from '@buybuild/contracts/types';
import type { MaterialEnquiriesService } from '../orders/material-enquiries.service.js';
import type { OrdersService } from '../orders/orders.service.js';
import type { PayoutsService } from '../payouts/payouts.service.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { sellerApplicationReviewed } from '../notifications/review-messages.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../platform/http/app-error.js';
import type { StorageService } from '../../platform/storage/storage.service.js';
import type {
  NewSellerApplication,
  SellerProductFilter,
  SellerRepository,
} from './seller.repository.js';
import { panContext, sealPan } from '../identity/identity-numbers.js';
import { parseListing, parseOffers, storedListing, type ApplicationListing } from './application-listing.js';
import { erasedPhone } from '../identity/erased-phone.js';
import { refuseOwnReview } from '../identity/refuse-own-review.js';
import { assertCleanText } from '../../platform/content/word-filter.js';
import { stripPaperMetadata } from '../../platform/storage/strip-metadata.js';

type Repository = Pick<
  SellerRepository,
  | 'findById'
  | 'findDocument'
  | 'findForUser'
  | 'findProducts'
  | 'findSellerForUser'
  | 'listDocuments'
  | 'listForReview'
  | 'listOffers'
  | 'listSellers'
  | 'listProducts'
  | 'listShelves'
  | 'removeProducts'
  | 'saveProducts'
  | 'listPincodes'
  | 'removeDocument'
  | 'replacePincodes'
  | 'review'
  | 'saveDocument'
  | 'saveOffer'
  | 'setCommission'
  | 'setDeliveryTerms'
  | 'setStatus'
  | 'startDraft'
  | 'submit'
>;

/** Only what this module needs: it does not know where bytes actually live. */
type Storage = Pick<StorageService, 'read' | 'remove' | 'save'>;

const SELLER_TYPES = new Set(['materials', 'properties', 'services']);

/** Matches the order and listing codes: BNB-SELLER-2026-123456. */
export function newSellerReference(): string {
  const year = new Date().getFullYear();
  return `BNB-SELLER-${year}-${Math.floor(100000 + Math.random() * 900000)}`;
}

/**
 * Whether a shop is live. A commission rate is needed only while buyers can
 * order: until then an approved shop is shown without one (orders.repository.ts).
 */
function isLive(commissionBp: number | null, pincodeCount: number): boolean {
  const isOrdering = process.env.MATERIALS_ORDERING?.trim() === 'true';
  return pincodeCount > 0 && (commissionBp !== null || !isOrdering);
}

/** Digits only, so "•••• •••• 8890" and "1234-5678" both give "8890". */
function lastFourDigits(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;

  const digits = raw.replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : null;
}

function trimmedOrNull(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;

  const value = raw.trim();
  return value === '' ? null : value;
}

/**
 * Everything the wizard collects that is not one of the named columns.
 *
 * Whitelisted rather than spread. Spreading the request body into storage is a
 * mistake this codebase has made three times — it is how `role`, `isVerified`
 * and a phone number all became things a client could set. Here it would also
 * be how a full Aadhaar number ends up in a jsonb column after all the care
 * taken to keep only its last four.
 */
const WIZARD_SECTIONS = ['selling', 'business', 'declarations'] as const;

const FORBIDDEN_KEYS = /aadhaar|pan|account|ifsc|cheque|password|otp|token/i;

function pickWizardData(source: Record<string, unknown>): Record<string, unknown> {
  const picked: Record<string, unknown> = {};

  for (const section of WIZARD_SECTIONS) {
    const value = source[section];
    if (value === undefined || value === null || typeof value !== 'object') continue;

    const clean: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      // Documents are not stored at all — there is nowhere to put a file — and
      // anything that reads like an identity or bank number is dropped here so
      // it cannot arrive by a route the named columns are guarding.
      if (key === 'documents' || FORBIDDEN_KEYS.test(key)) continue;
      clean[key] = entry;
    }

    picked[section] = clean;
  }

  return picked;
}

/** A stored listing with product names, for the reviewer. Prices are theirs to check. */
function forReview(
  listing: ApplicationListing | null,
  products: Map<string, { id: string; name: string; unit: string }>,
) {
  if (listing === null) return null;

  return {
    pincodes: listing.pincodes,
    products: listing.offers.flatMap((offer) => {
      const product = products.get(offer.skuId);
      return product
        ? [{ skuId: offer.skuId, name: product.name, unit: product.unit, pricePaise: offer.pricePaise }]
        : [];
    }),
  };
}

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 50;

/** A query string is whatever somebody typed. Nothing here trusts its shape. */
function toProductFilter(query: Record<string, unknown>): SellerProductFilter {
  const asPositiveInt = (value: unknown, fallback: number, max: number) => {
    const n = Number.parseInt(String(value ?? ''), 10);
    return Number.isInteger(n) && n >= 1 ? Math.min(n, max) : fallback;
  };
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

  return {
    q: text(query.q).slice(0, 120),
    category: text(query.category) === '' ? null : text(query.category),
    subcategory: text(query.subcategory) === '' ? null : text(query.subcategory),
    needs: query.needs === 'price' || query.needs === 'stock' ? query.needs : null,
    mineOnly: query.mine === 'true' || query.mine === true,
    page: asPositiveInt(query.page, 1, 100_000),
    limit: asPositiveInt(query.limit, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE),
  };
}

export class SellerService {
  constructor(
    private readonly repository: Repository,
    private readonly storage: Storage,
    /** Optional so existing tests construct the service unchanged. */
    private readonly notifications?: Pick<NotificationsService, 'record'>,
    /** Orders are the orders module's; this only asks it for one seller's. */
    private readonly orderBook?: Pick<OrdersService, 'listForSeller'>,
    /** Payouts are the payouts module's; this only asks it for one seller's statement. */
    private readonly earnings?: Pick<PayoutsService, 'statement'>,
    /** Enquiries are the orders module's too; this asks for one seller's, or how many each has waiting. */
    private readonly enquiryBook?: Pick<MaterialEnquiriesService, 'listForSeller' | 'newBySeller' | 'setStatus'>,
  ) {}

  async mine(userId: string) {
    const row = await this.repository.findForUser(userId);
    if (row === null) return null;

    return {
      referenceNumber: row.referenceNumber,
      status: row.status,
      sellerTypes: row.sellerTypes,
      businessName: row.businessName,
      submittedAt: row.submittedAt?.toISOString() ?? null,
      reviewerFeedback: row.reviewerFeedback,
    };
  }

  /**
   * The scans an applicant may send, and what the wizard calls each one.
   *
   * The list is here rather than only in the database CHECK because a kind the
   * server does not recognise should be a 400 with a readable message, not a
   * constraint violation surfacing as a 500.
   *
   * No Aadhaar card image, for the reason in AGENT_DOCUMENT_KINDS; scans sent
   * before this stay readable to reviewers until they are purged.
   */
  static readonly DOCUMENT_KINDS = new Map([
    ['pan', 'PAN card'],
    ['address_proof', 'Address proof'],
    ['gst_certificate', 'GST registration certificate'],
    ['business_proof', 'Business registration proof'],
    ['bank_proof', 'Cancelled cheque or bank statement'],
  ]);

  /**
   * When documents may still be changed.
   *
   * Not while a reviewer has it open: swapping the Aadhaar out from under
   * somebody halfway through checking it is how a decision ends up recorded
   * against evidence that is no longer there. And not after approval, because
   * at that point the documents are the record of why.
   */
  private static readonly LOCKED_STATUSES = new Set([
    'identity_review',
    'professional_review',
    'approved',
  ]);

  /** None before the first upload: an application starts with whichever comes first. */
  async myDocuments(userId: string) {
    const application = await this.repository.findForUser(userId);

    return application === null ? [] : this.repository.listDocuments(application.id);
  }

  /**
   * Stores one scan against the signed-in account's own application, opening
   * a draft of it if there is none: the wizard asks for scans before the
   * application is sent.
   *
   * The bytes go to storage first and the row second. The other order would
   * leave a row pointing at a file that does not exist if the write failed —
   * and a reviewer clicking it would get an error with no way to tell whether
   * the applicant had uploaded anything at all.
   *
   * A replaced document's file is removed after the row is updated, so a
   * failure there leaves an orphaned file rather than a row pointing at
   * nothing. Wasted bytes beat a broken reference.
   */
  async saveDocument(
    userId: string,
    kind: string,
    bytes: Buffer,
    contentType: string,
    originalName: string,
  ) {
    if (!SellerService.DOCUMENT_KINDS.has(kind)) {
      throw new BadRequestError(
        'DOCUMENT_KIND_UNKNOWN',
        `"${kind}" is not a document this form asks for.`,
      );
    }

    const application =
      (await this.repository.findForUser(userId)) ??
      (await this.repository.startDraft({ userId, referenceNumber: newSellerReference() }));

    if (SellerService.LOCKED_STATUSES.has(application.status)) {
      throw new ConflictError(
        'APPLICATION_LOCKED',
        application.status === 'approved'
          ? 'This application is approved. Its documents cannot be changed.'
          : 'Somebody is reviewing this application. Documents cannot be changed until they are done.',
      );
    }

    const stored = await this.storage.save('kyc', stripPaperMetadata(bytes, contentType), contentType);

    let saved: Awaited<ReturnType<SellerRepository['saveDocument']>>;
    try {
      saved = await this.repository.saveDocument({
        userId,
        applicationId: application.id,
        kind,
        storageKey: stored.key,
        contentType: stored.contentType,
        sizeBytes: stored.sizeBytes,
        // Trimmed and stripped of anything path-shaped. It is only ever printed
        // for a reviewer, but a name is the one field here the applicant writes.
        originalName: originalName.replace(/[/\\]/g, '').trim().slice(0, 120) || 'document',
      });
    } catch (error) {
      // No row points at this scan, so nothing would ever remove it later.
      await this.storage.remove(stored.key);
      throw error;
    }
    const { document, replacedKey } = saved;

    if (replacedKey !== null) await this.storage.remove(replacedKey);

    return document;
  }

  async removeDocument(userId: string, documentId: string) {
    const application = await this.repository.findForUser(userId);
    const document = await this.repository.findDocument(documentId);

    // Same message either way: telling a stranger "that exists but is not
    // yours" confirms a document id belongs to somebody.
    if (application === null || document === null || document.applicationId !== application.id) {
      throw new NotFoundError('DOCUMENT_NOT_FOUND', 'That document is not here.');
    }
    if (SellerService.LOCKED_STATUSES.has(application.status)) {
      throw new ConflictError(
        'APPLICATION_LOCKED',
        'Documents cannot be changed while this application is being reviewed.',
      );
    }

    const key = await this.repository.removeDocument(documentId);
    if (key !== null) await this.storage.remove(key);
  }

  /** Every document on an application, for the reviewer's queue. */
  async documentsForReview(applicationId: string) {
    return this.repository.listDocuments(applicationId);
  }

  /**
   * Opens one document's bytes for a reviewer.
   *
   * Deliberately not reachable by the applicant. These are Aadhaar and PAN
   * cards; every route that can return one is a route that has to be right, so
   * there is one, and it is behind the admin guard.
   */
  async readDocumentForReview(documentId: string) {
    const document = await this.repository.findDocument(documentId);

    if (document === null) {
      throw new NotFoundError('DOCUMENT_NOT_FOUND', 'That document is not here.');
    }

    const file = await this.storage.read(document.storageKey);

    return { ...file, originalName: document.originalName, kind: document.kind };
  }

  async listForReview() {
    const rows = await this.repository.listForReview();

    // Every product named across the queue, in one query, so a reviewer sees
    // names rather than ids. A product since taken off the catalogue drops
    // out here, as it will when the listing goes live.
    const listings = new Map(rows.map((row) => [row.id, storedListing(row.wizardData)]));
    const skuIds = [...new Set([...listings.values()].flatMap((listing) => listing?.offers.map((offer) => offer.skuId) ?? []))];
    const products = new Map((await this.repository.findProducts(skuIds)).map((product) => [product.id, product]));

    return rows.map((row) => ({
      id: row.id,
      referenceNumber: row.referenceNumber,
      status: row.status,
      sellerTypes: row.sellerTypes,
      businessName: row.businessName,
      businessType: row.businessType,
      gstin: row.gstin,
      primaryCity: row.primaryCity,
      aadhaarLast4: row.aadhaarLast4,
      bankAccountLast4: row.bankAccountLast4,
      applicantName: row.applicantName,
      applicantPhone: row.applicantPhone,
      submittedAt: row.submittedAt?.toISOString() ?? null,
      listing: forReview(listings.get(row.id) ?? null, products),
    }));
  }

  /**
   * The catalogue, for somebody applying to sell: any signed-in account.
   * The same list a seller prices from, with nothing of anybody's own on it.
   */
  async catalogueForApplicant(query: Record<string, unknown>) {
    const filter = { ...toProductFilter(query), mineOnly: false, needs: null };
    const page = await this.repository.listProducts(null, filter);

    return {
      items: page.items.map((item) => ({
        ...item,
        myPricePaise: item.myPricePaise === null ? null : Number(item.myPricePaise),
        // A product with no options has no group to join, so these come back null.
        optionNames: item.optionNames ?? [],
      })),
      total: page.total,
      page: filter.page,
      limit: filter.limit,
      myOfferCount: 0,
      needPriceCount: 0,
      outOfStockCount: 0,
    };
  }

  /** The shelves to browse what may be sold, three levels deep; empty ones left out. */
  async shelves() {
    const { rows, names } = await this.repository.listShelves();
    interface Shelf {
      slug: string;
      name: string;
      count: number;
      subcategories: Shelf[];
    }
    const order = new Map(names.map((each, index) => [each.slug, index]));
    const nameOf = new Map(names.map((each) => [each.slug, each.name]));
    const put = (shelves: Shelf[], slug: string, name: string, total: number) => {
      let shelf = shelves.find((each) => each.slug === slug);
      if (shelf === undefined) {
        shelf = { slug, name, count: 0, subcategories: [] };
        shelves.push(shelf);
      }
      shelf.count += total;
      return shelf.subcategories;
    };

    const top: Shelf[] = [];
    for (const row of rows) {
      const inside = put(top, row.category, row.categoryName, row.total);
      // A retired shelf is not offered; its products still count above it.
      const subName = row.subcategory === null ? undefined : nameOf.get(row.subcategory);
      if (row.subcategory === null || subName === undefined) continue;
      const types = put(inside, row.subcategory, subName, row.total);
      const typeName = row.productType === null ? undefined : nameOf.get(row.productType);
      if (row.productType !== null && typeName !== undefined) put(types, row.productType, typeName, row.total);
    }
    const sort = (shelves: Shelf[]) => {
      shelves.sort((a, b) => (order.get(a.slug) ?? 0) - (order.get(b.slug) ?? 0));
      for (const shelf of shelves) sort(shelf.subcategories);
    };
    for (const category of top) sort(category.subcategories);
    return top;
  }

  /**
   * Takes an application the wizard has finished.
   *
   * The status is set here, not read from the request: an applicant who could
   * send `status: "approved"` would approve themselves.
   */
  async submit(body: unknown, userId: string, reference: string) {
    // Sending again would put an approved seller back in the queue, over the
    // answers they were approved on.
    const existing = await this.repository.findForUser(userId);
    if (existing !== null && SellerService.LOCKED_STATUSES.has(existing.status)) {
      throw new ConflictError(
        'APPLICATION_LOCKED',
        existing.status === 'approved'
          ? 'This application is already approved.'
          : 'Somebody is reviewing this application. It cannot be changed until they are done.',
      );
    }

    const source = (body ?? {}) as Record<string, unknown>;

    const selling = (source.selling ?? {}) as Record<string, unknown>;
    const business = (source.business ?? {}) as Record<string, unknown>;
    const identity = (source.identity ?? {}) as Record<string, unknown>;
    const bank = (source.bank ?? {}) as Record<string, unknown>;

    const sellerTypes = Array.isArray(selling.selectedTypes)
      ? selling.selectedTypes.filter(
          (type): type is string => typeof type === 'string' && SELLER_TYPES.has(type),
        )
      : [];

    if (sellerTypes.length === 0) {
      throw new BadRequestError(
        'NO_SELLER_TYPE',
        'Choose at least one of materials, properties or services.',
      );
    }

    // A materials seller says where he delivers and what he sells before he
    // is approved, so approval can put him live (application-listing.ts).
    let listing: ApplicationListing | null = null;
    if (sellerTypes.includes('materials')) {
      listing = parseListing(source.listing);
      const found = await this.repository.findProducts(listing.offers.map((offer) => offer.skuId));
      if (found.length !== listing.offers.length) {
        throw new BadRequestError(
          'SKU_NOT_FOUND',
          'One of those products is no longer in the catalogue. Remove it and send again.',
        );
      }
    }

    const gstin = trimmedOrNull(business.gstin)?.toUpperCase() ?? null;
    if (gstin !== null && gstin.length !== 15) {
      throw new BadRequestError('INVALID_GSTIN', 'A GSTIN is 15 characters.');
    }

    // A masked PAN is what the browser shows once one has been entered, and
    // "XXXXX1234X" passes the PAN pattern — X is an uppercase letter, so the
    // mask is structurally a valid PAN and the database CHECK would accept it
    // too. Storing it would put a PAN on file that can never be verified, so
    // an all-X prefix is dropped. Dropped rather than refused: a resubmission
    // that echoes back the mask should not be a dead end, and a missing PAN is
    // visible to whoever reviews it.
    const panNumber = trimmedOrNull(identity.panNumber)?.toUpperCase() ?? null;
    const isRealPan =
      panNumber !== null &&
      /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(panNumber) &&
      !panNumber.startsWith('XXXXX');
    const storablePan = isRealPan ? panNumber : null;

    const ifscCode = trimmedOrNull(bank.ifscCode)?.toUpperCase() ?? null;
    if (ifscCode !== null && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode)) {
      throw new BadRequestError('INVALID_IFSC', 'That is not a valid IFSC code.');
    }

    assertCleanText({
      businessName: trimmedOrNull(business.businessName),
      businessType: trimmedOrNull(business.businessType),
      city: trimmedOrNull(business.primaryCity) ?? trimmedOrNull(source.primaryCity),
    });

    const application: NewSellerApplication = {
      userId,
      referenceNumber: reference,
      sellerTypes,
      businessName: trimmedOrNull(business.businessName),
      businessType: trimmedOrNull(business.businessType),
      gstin,
      primaryCity: trimmedOrNull(business.primaryCity) ?? trimmedOrNull(source.primaryCity),
      // Only ever the last four. The full number is not stored anywhere.
      aadhaarLast4: lastFourDigits(identity.aadhaarNumber),
      // Sealed: the plain column is never written (identity-numbers.ts).
      panNumber: null,
      ...(storablePan === null
        ? { panEnc: null, panLast4: null }
        : sealPan(storablePan, panContext.sellerApplication(userId))),
      bankAccountLast4: lastFourDigits(bank.accountNumber),
      ifscCode,
      accountHolderName: trimmedOrNull(bank.accountHolderName),
      // The listing as checked above, never as sent.
      wizardData: listing === null ? pickWizardData(source) : { ...pickWizardData(source), listing },
      submittedAt: new Date(),
    };

    const saved = await this.repository.submit(application);

    return {
      referenceNumber: saved.referenceNumber,
      status: saved.status,
      sellerTypes: saved.sellerTypes,
      businessName: saved.businessName,
      submittedAt: saved.submittedAt?.toISOString() ?? null,
      reviewerFeedback: saved.reviewerFeedback,
    };
  }

  /**
   * An admin's decision on one application.
   *
   * Rejecting or asking for more without saying why leaves the applicant with
   * a status and no way to act on it, so a reason is required for both. An
   * approval needs none.
   */
  async review(input: {
    id: string;
    decision: unknown;
    feedback: unknown;
    adminUserId: string;
    reviewerStaffRoles?: readonly StaffRole[];
  }) {
    const decision = String(input.decision);
    if (!['approved', 'rejected', 'more_info_required'].includes(decision)) {
      throw new BadRequestError(
        'INVALID_DECISION',
        'Approve, reject, or ask for more information.',
      );
    }

    const feedback = typeof input.feedback === 'string' ? input.feedback.trim() : '';
    if (decision !== 'approved' && feedback === '') {
      throw new BadRequestError(
        'FEEDBACK_REQUIRED',
        'Say what is wrong, so the applicant can fix it.',
      );
    }

    const existing = await this.repository.findById(input.id);
    if (existing === null) {
      throw new NotFoundError('APPLICATION_NOT_FOUND', 'No such application.');
    }
    refuseOwnReview(existing.userId, input.adminUserId, input.reviewerStaffRoles);

    // A draft is something the applicant has not sent yet.
    if (existing.status === 'draft') {
      throw new ConflictError('NOT_SUBMITTED', 'That application has not been submitted yet.');
    }

    const status = decision as 'approved' | 'rejected' | 'more_info_required';
    const notifications = this.notifications;
    const saved = await this.repository.review(
      {
        id: input.id,
        status,
        reviewerFeedback: feedback === '' ? null : feedback,
        reviewedBy: input.adminUserId,
      },
      // The applicant hears about the decision in the same transaction that
      // records it — and approval creates the seller in that one too.
      notifications &&
        (async (tx, reviewed) => {
          await notifications.record(tx, sellerApplicationReviewed(status, reviewed));
        }),
    );

    if (saved === null) {
      throw new NotFoundError('APPLICATION_NOT_FOUND', 'No such application.');
    }

    return {
      id: saved.id,
      referenceNumber: saved.referenceNumber,
      status: saved.status,
      reviewerFeedback: saved.reviewerFeedback,
      applicantUserId: existing.userId,
      businessName: existing.businessName,
    };
  }

  /**
   * The seller behind this account, or a refusal.
   *
   * Being signed in is not being a seller. Approval grants the seller row, and
   * this is the only door to everything a seller can do — pricing goods and
   * naming the places he delivers to.
   */
  async requireSeller(userId: string) {
    const seller = await this.repository.findSellerForUser(userId);

    if (seller === null) {
      throw new ForbiddenError(
        'NOT_A_SELLER',
        'Your seller application has not been approved yet.',
      );
    }
    if (seller.status !== 'active') {
      throw new ForbiddenError('SELLER_SUSPENDED', 'This seller account is suspended.');
    }

    return seller;
  }

  /** Everything a seller needs to see about himself in one read. */
  async workspace(userId: string) {
    const seller = await this.requireSeller(userId);

    const [pincodes, offers] = await Promise.all([
      this.repository.listPincodes(seller.id),
      this.repository.listOffers(seller.id),
    ]);

    return {
      id: seller.id,
      businessName: seller.businessName,
      status: seller.status,
      commissionBp: seller.commissionBp,
      deliveryFeePaise:
        seller.deliveryFeePaise === null ? null : Number(seller.deliveryFeePaise),
      freeAbovePaise: seller.freeAbovePaise === null ? null : Number(seller.freeAbovePaise),
      /**
       * Said plainly rather than left for the seller to work out from what
       * is missing: he can list goods and nobody can buy them, which looks
       * like a broken shop rather than a missing setting.
       */
      canSell: isLive(seller.commissionBp, pincodes.length),
      pincodes,
      offers: offers.map((offer) => ({
        ...offer,
        pricePaise: Number(offer.pricePaise),
        mrpPaise: offer.mrpPaise === null ? null : Number(offer.mrpPaise),
      })),
    };
  }

  /**
   * The orders placed with this seller.
   *
   * The seller id comes from `requireSeller`, never from the request, so an
   * account can only ever see its own orders, and a suspended seller none.
   */
  async orders(userId: string, query: Record<string, unknown>) {
    const seller = await this.requireSeller(userId);
    if (!this.orderBook) throw new Error('SellerService was built without the orders service.');

    return this.orderBook.listForSeller(seller.id, query);
  }

  /**
   * What this seller is owed and what has been paid. The seller id comes from
   * the session, so a seller cannot ask for anybody else's statement, and a
   * suspended seller is refused like everywhere else here (decision C9).
   */
  async statement(userId: string, query: Record<string, unknown>) {
    const seller = await this.requireSeller(userId);
    if (!this.earnings) throw new Error('SellerService was built without the payouts service.');

    return this.earnings.statement(seller.id, query);
  }

  /**
   * The enquiries buyers sent this seller, with their name and number.
   *
   * As with orders, the seller id comes from `requireSeller`: an account sees
   * only its own enquiries, and a suspended seller none.
   */
  async enquiries(userId: string, query: Record<string, unknown>) {
    const seller = await this.requireSeller(userId);
    if (!this.enquiryBook) throw new Error('SellerService was built without the enquiries service.');

    return this.enquiryBook.listForSeller(seller.id, query);
  }

  /** Marks one of this seller's enquiries called or closed. */
  async setEnquiryStatus(userId: string, enquiryId: string, body: unknown) {
    const seller = await this.requireSeller(userId);
    if (!this.enquiryBook) throw new Error('SellerService was built without the enquiries service.');

    return this.enquiryBook.setStatus(seller.id, enquiryId, body);
  }

  /**
   * One page of products this seller may put a price against.
   *
   * Paged and filtered on the server. This returned the whole catalogue while
   * that was twelve products; one research import made it six hundred, and a
   * seller scrolling for his three is a seller who lists nothing.
   *
   * Money comes back as an integer count of paise — the `bigint` column
   * arrives as a string so a large number cannot be quietly rounded.
   */
  async products(userId: string, query: Record<string, unknown>) {
    const seller = await this.requireSeller(userId);
    const page = await this.repository.listProducts(seller.id, toProductFilter(query));

    return {
      items: page.items.map((item) => ({
        ...item,
        myPricePaise: item.myPricePaise === null ? null : Number(item.myPricePaise),
        // A product with no options has no group to join, so these come back null.
        optionNames: item.optionNames ?? [],
      })),
      total: page.total,
      page: toProductFilter(query).page,
      limit: toProductFilter(query).limit,
      myOfferCount: page.myOfferCount,
      needPriceCount: page.needPriceCount,
      outOfStockCount: page.outOfStockCount,
    };
  }

  /**
   * Where this seller can deliver.
   *
   * The whole set every time, because the seller is answering one question and
   * a partial answer leaves the two sides to drift. Duplicates are folded
   * rather than refused — sending 580020 twice is a slip, not a request that
   * needs an error.
   */
  async replacePincodes(userId: string, input: unknown) {
    const seller = await this.requireSeller(userId);
    const raw = (input as { pincodes?: unknown })?.pincodes;

    if (!Array.isArray(raw)) {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Send the pincodes you deliver to.');
    }

    const pincodes = [...new Set(raw.map((value) => String(value).trim()))];

    for (const pincode of pincodes) {
      if (!/^[1-9][0-9]{5}$/.test(pincode)) {
        throw new BadRequestError('INVALID_PINCODE', `${pincode} is not a pincode.`);
      }
    }

    // A cap, because this arrives as one request and India has 19,586 of them.
    if (pincodes.length > 500) {
      throw new BadRequestError(
        'TOO_MANY_PINCODES',
        'That is more than 500 pincodes. Tell us the areas you actually deliver to.',
      );
    }

    return this.repository.replacePincodes(seller.id, pincodes);
  }

  /**
   * What this seller charges to deliver.
   *
   * Null means the platform's rates apply; zero means he delivers free. The
   * two are different answers and the order service reads them as a set — a
   * seller who names a fee and no threshold means "always this fee", rather
   * than inheriting a free-above number he never agreed to.
   */
  async setDeliveryTerms(userId: string, input: unknown) {
    const seller = await this.requireSeller(userId);
    const body = (input ?? {}) as Record<string, unknown>;

    const deliveryFeePaise = optionalPaise(body.deliveryFeePaise);
    if (deliveryFeePaise === INVALID || (deliveryFeePaise !== null && deliveryFeePaise < 0)) {
      throw new BadRequestError(
        'INVALID_DELIVERY_FEE',
        'A delivery charge is a whole number of paise, or nothing at all to use ours.',
      );
    }

    const freeAbovePaise = optionalPaise(body.freeAbovePaise);
    if (freeAbovePaise === INVALID || (freeAbovePaise !== null && freeAbovePaise <= 0)) {
      throw new BadRequestError(
        'INVALID_FREE_ABOVE',
        'Free delivery above nil would be free delivery always — set the charge to zero instead.',
      );
    }

    /**
     * A threshold with no charge behind it decides nothing: delivery would
     * fall back to the platform's rates, and the number the seller typed
     * would quietly do nothing at all.
     */
    if (deliveryFeePaise === null && freeAbovePaise !== null) {
      throw new BadRequestError(
        'FREE_ABOVE_WITHOUT_FEE',
        'Set your own delivery charge first, or that threshold changes nothing.',
      );
    }

    const saved = await this.repository.setDeliveryTerms(seller.id, {
      deliveryFeePaise,
      freeAbovePaise,
    });
    if (saved === null) throw new NotFoundError('SELLER_NOT_FOUND', 'No such seller.');

    return {
      deliveryFeePaise: saved.deliveryFeePaise === null ? null : Number(saved.deliveryFeePaise),
      freeAbovePaise: saved.freeAbovePaise === null ? null : Number(saved.freeAbovePaise),
    };
  }

  /**
   * A seller's terms for one product.
   *
   * He prices a product the platform already lists; he does not invent one.
   * Letting sellers create products is how the same bag of cement ends up in
   * the catalogue forty times with forty spellings, and nothing can be
   * compared.
   */
  async saveOffer(userId: string, input: unknown) {
    const seller = await this.requireSeller(userId);
    const body = (input ?? {}) as Record<string, unknown>;

    const skuId = typeof body.skuId === 'string' ? body.skuId : '';
    const [product] = await this.repository.findProducts(skuId === '' ? [] : [skuId]);

    if (!product) {
      throw new NotFoundError('SKU_NOT_FOUND', 'No such product in the catalogue.');
    }

    const pricePaise = wholePaise(body.pricePaise);
    if (pricePaise === null || pricePaise <= 0) {
      throw new BadRequestError('INVALID_PRICE', 'A price is a whole number of paise above nil.');
    }

    const mrpPaise = body.mrpPaise === undefined || body.mrpPaise === null
      ? null
      : wholePaise(body.mrpPaise);
    if (body.mrpPaise !== undefined && body.mrpPaise !== null && mrpPaise === null) {
      throw new BadRequestError('INVALID_MRP', 'An MRP is a whole number of paise.');
    }

    /**
     * An MRP below the price would render as a struck-through number smaller
     * than what is being charged — a discount claim that reads as a markup.
     */
    if (mrpPaise !== null && mrpPaise < pricePaise) {
      throw new BadRequestError(
        'MRP_BELOW_PRICE',
        'The MRP cannot be lower than the price you are charging.',
      );
    }

    const minOrderQty = wholePaise(body.minOrderQty) ?? 1;
    if (minOrderQty < 1) {
      throw new BadRequestError('INVALID_MINIMUM', 'A minimum order is at least one.');
    }

    /**
     * How many he has, or nothing at all.
     *
     * Absent means he does not count — a fabricator making to order has no
     * meaningful number, and demanding one would mean inventing a figure that
     * goes stale. He keeps the plain in-stock switch instead.
     */
    const stockQty = body.stockQty === null || body.stockQty === undefined
      ? null
      : wholePaise(body.stockQty);

    if (stockQty !== null && (stockQty === undefined || stockQty < 0)) {
      throw new BadRequestError(
        'INVALID_STOCK',
        'Stock is a whole number of units, or leave it blank if you do not count.',
      );
    }

    /** Days to send it out, 0 the same day; absent or null means not said. */
    const isDispatchGiven = body.dispatchDays !== undefined && body.dispatchDays !== null;
    const dispatchDays = isDispatchGiven ? wholePaise(body.dispatchDays) : null;
    if (isDispatchGiven && (dispatchDays === null || dispatchDays < 0 || dispatchDays > 60)) {
      throw new BadRequestError('INVALID_DISPATCH_DAYS', 'Dispatch time is 0 to 60 days.');
    }

    return this.repository.saveOffer({
      dispatchDays,
      sellerId: seller.id,
      skuId: product.id,
      pricePaise,
      mrpPaise,
      // Counting to zero says out of stock, whatever the switch says. Two
      // places to say the same thing is two places to disagree.
      inStock: stockQty === null ? body.inStock !== false : stockQty > 0,
      stockQty: stockQty ?? null,
      minOrderQty,
      isActive: body.isActive !== false,
    });
  }

  /**
   * Many of his products at once, up to 500: what he ticked, or a whole rate
   * list. One with no price is kept in his shop, hidden until it has one.
   */
  async saveProducts(userId: string, input: unknown) {
    const seller = await this.requireSeller(userId);
    const listed = parseOffers((input as { offers?: unknown } | null)?.offers);
    const found = await this.repository.findProducts(listed.map((offer) => offer.skuId));
    if (found.length !== listed.length) {
      throw new BadRequestError('SKU_NOT_FOUND', 'One of those products is no longer in the catalogue.');
    }
    await this.repository.saveProducts(seller.id, listed);
    return { saved: listed.length };
  }

  /** Takes products out of his shop, up to 500 at once. */
  async removeProducts(userId: string, input: unknown) {
    const seller = await this.requireSeller(userId);
    const skuIds = parseOffers(
      ((input as { skuIds?: unknown[] } | null)?.skuIds ?? []).map((skuId) => ({ skuId })),
    ).map((offer) => offer.skuId);
    await this.repository.removeProducts(seller.id, skuIds);
    return { removed: skuIds.length };
  }

  /**
   * Every seller, for the console, with how many buyers wait for a call back.
   *
   * The owner's phone is left out unless the caller says this viewer may have
   * it, and always for a deleted account, whose number is a placeholder.
   */
  async listSellers({ withOwnerPhone = false } = {}) {
    if (!this.enquiryBook) throw new Error('SellerService was built without the enquiries service.');
    const [rows, waiting] = await Promise.all([this.repository.listSellers(), this.enquiryBook.newBySeller()]);

    return rows.map(({ ownerId, ownerPhone, ...row }) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      newEnquiryCount: waiting.get(row.id)?.total ?? 0,
      oldestNewEnquiryAt: waiting.get(row.id)?.oldestAt?.toISOString() ?? null,
      ...(withOwnerPhone && ownerPhone !== erasedPhone(ownerId) ? { ownerPhone } : {}),
      /**
       * Said here rather than worked out in the browser, so the console and
       * the seller's own screen cannot disagree about whether he is trading.
       */
      canSell: row.status === 'active' && isLive(row.commissionBp, row.pincodeCount),
    }));
  }

  /**
   * What the platform keeps from this seller. An admin's decision, not his.
   *
   * Nothing can be sold until this is set — see the order service, which
   * refuses rather than defaulting to a rate nobody agreed to.
   */
  async setCommission(sellerId: string, input: unknown) {
    const commissionBp = wholePaise((input as { commissionBp?: unknown })?.commissionBp);

    if (commissionBp === null || commissionBp < 0 || commissionBp > 10_000) {
      throw new BadRequestError(
        'INVALID_COMMISSION',
        'A commission is between 0 and 10000 basis points — 250 is 2.5%.',
      );
    }

    const saved = await this.repository.setCommission(sellerId, commissionBp);
    if (saved === null) throw new NotFoundError('SELLER_NOT_FOUND', 'No such seller.');

    return saved;
  }

  /** Suspends or reactivates a seller from trading. Requires a clear reason. */
  async setStatus(sellerId: string, input: unknown) {
    const body = (input ?? {}) as Record<string, unknown>;
    const status = body.status;
    if (status !== 'active' && status !== 'suspended') {
      throw new BadRequestError('INVALID_STATUS', 'Status must be active or suspended.');
    }
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (reason.length < 3 || reason.length > 500) {
      throw new BadRequestError(
        'REASON_REQUIRED',
        'Explain why this seller is being suspended or reactivated (3–500 characters).',
      );
    }

    const saved = await this.repository.setStatus(sellerId, status);
    if (saved === null) throw new NotFoundError('SELLER_NOT_FOUND', 'No such seller.');

    return { ...saved, reason };
  }
}

/** Money and counts are whole numbers here, never a string or a fraction. */
function wholePaise(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

/**
 * Told apart from a missing one: absent means "use the platform's", and a
 * malformed value is a mistake worth refusing rather than reading as absent.
 */
const INVALID = Symbol('invalid');

function optionalPaise(value: unknown): number | null | typeof INVALID {
  if (value === undefined || value === null) return null;
  return typeof value === 'number' && Number.isInteger(value) ? value : INVALID;
}
