import type {
  MaterialEnquiryRequest,
  MaterialEnquiryResult,
  MyMaterialEnquiryPage,
  SellerEnquiry,
  SellerEnquiryPage,
} from '@buybuild/contracts/types';

import { materialEnquiryReceived } from '../notifications/lead-messages.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import type { EnquiryStatus, OrdersRepository } from './orders.repository.js';
import { requirePincode } from './shops.service.js';
import { assertCleanText } from '../../platform/content/word-filter.js';

type Repository = Pick<
  OrdersRepository,
  | 'findLiveSku'
  | 'findEnquiryTargets'
  | 'sendMaterialEnquiries'
  | 'listSellerEnquiries'
  | 'listBuyerEnquiries'
  | 'countNewEnquiriesBySeller'
  | 'setEnquiryStatus'
>;

/** Seller enquiries one buyer can send in a day: one per seller, so five sellers at once count five. */
export const MATERIAL_ENQUIRY_DAILY_CAP = 20;
export const MATERIAL_ENQUIRY_MAX_SELLERS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ENQUIRY_STATUSES: readonly EnquiryStatus[] = ['new', 'called', 'closed'];
const SELLER_PAGE_SIZE = 20;
const MAX_SELLER_PAGE_SIZE = 100;
const MAX_BUYER_PAGE_SIZE = 50;

type EnquiryRow = Awaited<ReturnType<OrdersRepository['listSellerEnquiries']>>['items'][number];

function toSellerEnquiry(row: EnquiryRow): SellerEnquiry {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    status: row.status,
    skuCode: row.skuCode,
    productName: row.productName,
    unit: row.unit,
    quantity: row.quantity,
    pincode: row.pincode,
    message: row.message,
    buyerName: row.buyerName,
    buyerPhone: row.buyerPhone,
  };
}

/** One answer for a seller who is not there and one who may not be asked. */
function sellerNotHere(): NotFoundError {
  return new NotFoundError(
    'SELLER_NOT_HERE',
    'One of these sellers no longer sells this to your pincode. Please pick again.',
  );
}

function toStatus(value: unknown): EnquiryStatus {
  const status = ENQUIRY_STATUSES.find((known) => known === value);
  if (!status) {
    throw new BadRequestError('INVALID_STATUS', `status is one of ${ENQUIRY_STATUSES.join(', ')}.`);
  }
  return status;
}

function positiveInt(value: unknown, fallback: number, max: number): number {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isInteger(parsed) && parsed >= 1 ? Math.min(parsed, max) : fallback;
}

/**
 * Buyers asking materials sellers to call back, while ordering is switched off.
 *
 * The buyer must be signed in, so a seller only ever receives a verified
 * number, and that number is read from the account, never typed. A buyer
 * chooses which sellers to ask; each one asked gets their own copy and their
 * own notification, and nobody else sees it.
 */
export class MaterialEnquiriesService {
  constructor(
    private readonly repository: Repository,
    private readonly notifications?: Pick<NotificationsService, 'record'>,
    /** Which of these sellers' accounts a block keeps this buyer from (BlocksService.enquiryBlocked). */
    private readonly blockedWith?: (buyerUserId: string, sellerUserIds: string[]) => Promise<string[]>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async send(userId: string, input: MaterialEnquiryRequest): Promise<MaterialEnquiryResult> {
    const pincode = requirePincode(input.pincode);
    assertCleanText({ message: input.message });
    const sellerIds = [...new Set(input.sellerIds)];
    if (sellerIds.length === 0 || sellerIds.length > MATERIAL_ENQUIRY_MAX_SELLERS) {
      throw new BadRequestError(
        'INVALID_SELLERS',
        `Pick between 1 and ${MATERIAL_ENQUIRY_MAX_SELLERS} sellers.`,
      );
    }

    const skuCode = input.skuCode?.trim() || null;
    const sku = skuCode === null ? null : await this.repository.findLiveSku(skuCode);
    if (skuCode !== null && sku === null) {
      throw new NotFoundError('PRODUCT_NOT_FOUND', 'This product is no longer listed.');
    }

    const targets = await this.repository.findEnquiryTargets(sellerIds, pincode, skuCode);
    if (targets.length !== sellerIds.length) throw sellerNotHere();
    if (targets.some((target) => target.userId === userId)) {
      throw new BadRequestError('OWN_SHOP', 'You cannot send an enquiry to your own shop.');
    }

    const blocked = await this.blockedWith?.(
      userId,
      targets.map((target) => target.userId),
    );
    const refuse = targets.filter((target) => blocked?.includes(target.userId)).map((target) => target.id);

    const productName = sku?.name ?? null;
    const notifications = this.notifications;
    const sellerUser = new Map(targets.map((target) => [target.id, target.userId]));

    const outcome = await this.repository.sendMaterialEnquiries({
      userId,
      sellerIds,
      skuCode,
      productName,
      unit: sku?.unit ?? null,
      quantity: input.quantity ?? null,
      pincode,
      message: input.message?.trim() || null,
      dailyCap: MATERIAL_ENQUIRY_DAILY_CAP,
      since: new Date(this.now().getTime() - DAY_MS),
      refuse,
      onSent: notifications
        ? async (tx, sent) => {
            // One at a time: these share the transaction's connection.
            for (const row of sent) {
              await notifications.record(
                tx,
                materialEnquiryReceived({
                  enquiryId: row.id,
                  sellerUserId: sellerUser.get(row.sellerId) ?? '',
                  productName,
                  pincode,
                }),
              );
            }
          }
        : undefined,
    });

    if (!outcome.ok) {
      if (outcome.reason === 'refused') throw sellerNotHere();
      throw outcome.reason === 'already_sent'
        ? new ConflictError(
            'ENQUIRY_ALREADY_SENT',
            'You have already asked these sellers about this. They have your number and will call you.',
          )
        : new ConflictError(
            'ENQUIRY_DAILY_LIMIT',
            `You can send ${MATERIAL_ENQUIRY_DAILY_CAP} enquiries a day. Try again tomorrow.`,
          );
    }

    const named = (sellerId: string) => ({
      sellerId,
      businessName: targets.find((target) => target.id === sellerId)?.businessName ?? '',
    });
    return {
      sentTo: outcome.sent.map((row) => named(row.sellerId)),
      alreadySent: outcome.alreadySent.map(named),
    };
  }

  /** What this buyer has sent. The shop's own status is its private note, so it is not here. */
  async listMine(userId: string, query: Record<string, unknown>): Promise<MyMaterialEnquiryPage> {
    const page = positiveInt(query.page, 1, 100_000);
    const limit = positiveInt(query.limit, SELLER_PAGE_SIZE, MAX_BUYER_PAGE_SIZE);
    const { items, total } = await this.repository.listBuyerEnquiries(userId, page, limit);

    return {
      items: items.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
      total,
      page,
      limit,
    };
  }

  /** One page of a seller's enquiries. The seller id comes from the session, never the request. */
  async listForSeller(sellerId: string, query: Record<string, unknown>): Promise<SellerEnquiryPage> {
    const status = query.status === undefined || query.status === '' ? null : toStatus(query.status);
    const page = positiveInt(query.page, 1, 100_000);
    const limit = positiveInt(query.limit, SELLER_PAGE_SIZE, MAX_SELLER_PAGE_SIZE);
    const result = await this.repository.listSellerEnquiries(sellerId, { status, page, limit });

    return {
      items: result.items.map(toSellerEnquiry),
      total: result.total,
      page,
      limit,
      newCount: result.newCount,
    };
  }

  /** For staff, who phone sellers with buyers waiting: numbers and a date, nothing about the buyers. */
  async newBySeller(): Promise<Map<string, { total: number; oldestAt: Date | null }>> {
    const rows = await this.repository.countNewEnquiriesBySeller();
    return new Map(rows.map(({ sellerId, total, oldestAt }) => [sellerId, { total, oldestAt }]));
  }

  /** Marks one of this seller's enquiries. Not found when it is someone else's. */
  async setStatus(sellerId: string, enquiryId: string, body: unknown): Promise<SellerEnquiry> {
    const status = toStatus(
      typeof body === 'object' && body !== null && 'status' in body ? body.status : undefined,
    );
    const row = UUID.test(enquiryId)
      ? await this.repository.setEnquiryStatus(sellerId, enquiryId, status)
      : null;
    if (!row) throw new NotFoundError('ENQUIRY_NOT_FOUND', 'No such enquiry.');
    return toSellerEnquiry(row);
  }
}
