import type {
  MaterialEnquiryListRequest,
  MaterialEnquiryListResult,
  MaterialEnquiryRequest,
  MaterialEnquiryResult,
  MyMaterialEnquiryPage,
  SellerEnquiry,
  SellerEnquiryPage,
} from '@buybuild/contracts/types';

import { materialEnquiryReceived } from '../notifications/lead-messages.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import type { EnquiryLine, EnquiryStatus, OrdersRepository, SentEnquiry } from './orders.repository.js';
import { requirePincode } from './shops.service.js';
import { assertCleanText } from '../../platform/content/word-filter.js';

type Repository = Pick<
  OrdersRepository,
  | 'findLiveSku'
  | 'findEnquiryTargets'
  | 'sendMaterialEnquiries'
  | 'listLiveOffers'
  | 'listSellerEnquiries'
  | 'listBuyerEnquiries'
  | 'countNewEnquiriesBySeller'
  | 'setEnquiryStatus'
>;

/** Shops one buyer can ask in a day: a shop counts once for each send, however many products. */
export const MATERIAL_ENQUIRY_DAILY_CAP = 20;
/** Product lines one buyer can send in a day, over all shops. */
export const MATERIAL_ENQUIRY_DAILY_ROW_CAP = 200;
export const MATERIAL_ENQUIRY_MAX_SELLERS = 5;
export const MATERIAL_ENQUIRY_MAX_ITEMS = 20;
const REPEAT_AFTER_DAYS = 7;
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
    'One of these sellers can’t take this enquiry. Please pick again.',
  );
}

/** Lowercase, as the database returns ids, so that one shop is one shop however it is typed. */
function pickedSellers(ids: string[]): string[] {
  const picked = [...new Set(ids.map((id) => id.toLowerCase()))];
  if (picked.length === 0 || picked.length > MATERIAL_ENQUIRY_MAX_SELLERS) {
    throw new BadRequestError('INVALID_SELLERS', `Pick between 1 and ${MATERIAL_ENQUIRY_MAX_SELLERS} sellers.`);
  }
  return picked;
}

function dailyLimit(): ConflictError {
  return new ConflictError(
    'ENQUIRY_DAILY_LIMIT',
    `You can ask ${MATERIAL_ENQUIRY_DAILY_CAP} shops a day, and you have reached that. Try again tomorrow.`,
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
    private readonly notifications?: Pick<NotificationsService, 'recordMany'>,
    /** Which of these sellers' accounts a block keeps this buyer from (BlocksService.enquiryBlocked). */
    private readonly blockedWith?: (buyerUserId: string, sellerUserIds: string[]) => Promise<string[]>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async send(userId: string, input: MaterialEnquiryRequest): Promise<MaterialEnquiryResult> {
    const pincode = requirePincode(input.pincode);
    assertCleanText({ message: input.message });
    const sellerIds = pickedSellers(input.sellerIds);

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

    const line = {
      skuCode,
      productName: sku?.name ?? null,
      unit: sku?.unit ?? null,
      quantity: input.quantity ?? null,
    };
    const outcome = await this.record(userId, targets, {
      lines: sellerIds.map((sellerId) => ({ ...line, sellerId })),
      pincode,
      message: input.message,
      refuse,
    });

    if (!outcome.ok) throw outcome.reason === 'refused' ? sellerNotHere() : dailyLimit();
    if (outcome.sent.length === 0) {
      throw new ConflictError(
        'ENQUIRY_ALREADY_SENT',
        `You have already asked these sellers about this. You can ask again after ${REPEAT_AFTER_DAYS} days.`,
      );
    }

    const named = ({ sellerId }: { sellerId: string }) => ({
      sellerId,
      businessName: targets.find((target) => target.id === sellerId)?.businessName ?? '',
    });
    return { sentTo: outcome.sent.map(named), alreadySent: outcome.alreadyAsked.map(named) };
  }

  /**
   * A list of products to up to five sellers, each sent only what it sells.
   *
   * A seller who cannot take it is left out and named by id alone, the same for
   * every reason. Asking again is not an error, so that a buyer whose answer was
   * lost on the way can press Send once more.
   */
  async sendList(userId: string, input: MaterialEnquiryListRequest): Promise<MaterialEnquiryListResult> {
    const pincode = requirePincode(input.pincode);
    assertCleanText({ message: input.message });
    const sellerIds = pickedSellers(input.sellerIds);
    // A product named twice is one line: where it was first named, with what was said last.
    const items = [...new Map(input.items.map((item) => [item.skuCode, item])).values()];
    if (items.length === 0 || items.length > MATERIAL_ENQUIRY_MAX_ITEMS) {
      throw new BadRequestError('INVALID_ITEMS', `A list has 1 to ${MATERIAL_ENQUIRY_MAX_ITEMS} products.`);
    }

    const others = (await this.repository.findEnquiryTargets(sellerIds, pincode, null)).filter(
      (target) => target.userId !== userId,
    );
    const blocked = await this.blockedWith?.(
      userId,
      others.map((target) => target.userId),
    );
    const shops = sellerIds.flatMap((id) =>
      others.filter((target) => target.id === id && !blocked?.includes(target.userId)),
    );

    const offered = await this.repository.listLiveOffers(
      shops.map((shop) => shop.id),
      items.map((item) => item.skuCode),
    );
    const lines = shops.flatMap((shop) =>
      items.flatMap((item) => {
        const offer = offered.find((row) => row.sellerId === shop.id && row.skuCode === item.skuCode);
        return offer
          ? [
              {
                sellerId: shop.id,
                skuCode: offer.skuCode,
                productName: offer.productName,
                unit: offer.unit,
                quantity: item.quantity ?? null,
              },
            ]
          : [];
      }),
    );

    const outcome = await this.record(userId, shops, { lines, pincode, message: input.message });
    // No seller is refused inside the send here: those were left out above.
    if (!outcome.ok) throw dailyLimit();

    const codes = (rows: { sellerId: string; skuCode: string | null }[], sellerId: string) =>
      rows.flatMap((row) => (row.sellerId === sellerId && row.skuCode !== null ? [row.skuCode] : []));
    return {
      shops: shops.map((shop) => ({
        sellerId: shop.id,
        businessName: shop.businessName,
        sent: codes(outcome.sent, shop.id),
        alreadyAsked: codes(outcome.alreadyAsked, shop.id),
      })),
      unavailable: sellerIds.filter((id) => !shops.some((shop) => shop.id === id)),
      soldByNone: items
        .map((item) => item.skuCode)
        .filter((code) => !lines.some((line) => line.skuCode === code)),
    };
  }

  /** The one write both kinds of send go through, with one notice for each shop it reaches. */
  private record(
    userId: string,
    targets: { id: string; userId: string }[],
    send: { lines: EnquiryLine[]; pincode: string; message?: string; refuse?: string[] },
  ) {
    const notifications = this.notifications;
    const now = this.now().getTime();
    return this.repository.sendMaterialEnquiries({
      ...send,
      userId,
      message: send.message?.trim() || null,
      dailyCap: MATERIAL_ENQUIRY_DAILY_CAP,
      rowCap: MATERIAL_ENQUIRY_DAILY_ROW_CAP,
      since: new Date(now - DAY_MS),
      repeatSince: new Date(now - REPEAT_AFTER_DAYS * DAY_MS),
      onSent: notifications
        ? (tx, sent: SentEnquiry[]) =>
            notifications.recordMany(
              tx,
              targets.flatMap((target) => {
                const rows = sent.filter((row) => row.sellerId === target.id);
                return rows[0]
                  ? [
                      materialEnquiryReceived({
                        enquiryId: rows[0].id,
                        sellerUserId: target.userId,
                        productNames: rows.flatMap((row) => row.productName ?? []),
                        pincode: send.pincode,
                      }),
                    ]
                  : [];
              }),
            )
        : undefined,
    });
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
