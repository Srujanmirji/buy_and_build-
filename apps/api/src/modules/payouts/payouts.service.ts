import type {
  PayoutBatch,
  PayoutDuePage,
  PayoutHistoryPage,
  SellerStatement,
  SellerStatementSummary,
} from '@buybuild/contracts/types';
import { zPayoutRequest } from '@buybuild/contracts/schemas';

import { BadRequestError, ConflictError } from '../../platform/http/app-error.js';
import { DUE_PAGE_SIZE, type PayoutsRepository } from './payouts.repository.js';

type Repository = Pick<
  PayoutsRepository,
  | 'dueForRelease'
  | 'holdDays'
  | 'recordPayout'
  | 'sellerBalances'
  | 'setHoldDays'
  | 'statementEntries'
> &
  Partial<Pick<PayoutsRepository, 'payoutHistory'>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PAGE = 100_000;

/** Longer than a season is somebody having typed 300 for 30. */
const MAX_HOLD_DAYS = 90;

/**
 * `bigint` columns arrive as strings so a large number cannot be quietly
 * rounded on the way out of the driver. Money crosses the wire as an integer
 * count of paise, so it is parsed here rather than in every caller.
 */
function paise(value: string | number | bigint | null): number {
  return Number(value ?? 0);
}

type BalanceRow = Awaited<ReturnType<PayoutsRepository['sellerBalances']>>[number];

const STATEMENT_PAGE_SIZE = 20;
const MAX_STATEMENT_PAGE_SIZE = 100;

/**
 * A seller's balance in paise. The admin balances screen and the seller's own
 * statement both go through this, so the two can never disagree.
 */
function toAmounts(row: BalanceRow | undefined): SellerStatementSummary {
  const releasable = paise(row?.releasablePaise ?? null);
  const paidOut = paise(row?.paidOutPaise ?? null);
  const adjustment = paise(row?.adjustmentPaise ?? null);
  return {
    awaitingDeliveryPaise: paise(row?.awaitingDeliveryPaise ?? null),
    heldPaise: paise(row?.heldPaise ?? null),
    releasablePaise: releasable,
    paidOutPaise: paidOut,
    adjustmentPaise: adjustment,
    // What is actually payable right now: released money, less what has
    // already gone out, plus or minus any correction. Derived rather than
    // stored, like every other balance here.
    owedNowPaise: releasable - paidOut + adjustment,
  };
}

function whole(value: unknown, fallback: number, max: number): number {
  const asked = Number.parseInt(String(value ?? ''), 10);
  return Number.isInteger(asked) && asked >= 1 ? Math.min(asked, max) : fallback;
}

/**
 * When a seller's money may leave, and how much of it there is.
 *
 * Nothing here sends money. Until Cashfree Payouts is live somebody settles up by hand
 * against these figures, and when it is live this is what the transfer
 * reconciles against — which is why it is worth being right now rather than
 * later.
 */
export class PayoutsService {
  constructor(private readonly repository: Repository) {}

  async settings() {
    return { holdDays: await this.repository.holdDays() };
  }

  /**
   * Changes the hold period for deliveries from here on.
   *
   * Deliveries already recorded keep the release date they were stamped with. A
   * seller told his money arrives on Thursday must not find it moved to
   * Saturday because somebody edited a setting on Wednesday.
   */
  async setHoldDays(input: unknown, adminId: string) {
    const body = (input ?? {}) as Record<string, unknown>;
    const holdDays = Number(body.holdDays);

    if (!Number.isInteger(holdDays) || holdDays < 0 || holdDays > MAX_HOLD_DAYS) {
      throw new BadRequestError(
        'HOLD_DAYS_INVALID',
        `The hold must be a whole number of days, from 0 to ${MAX_HOLD_DAYS}.`,
      );
    }

    const saved = await this.repository.setHoldDays(holdDays, adminId);
    return { holdDays: saved?.holdDays ?? holdDays };
  }

  /** What every seller is owed, split by whether it can be paid yet. */
  async balances() {
    const rows = await this.repository.sellerBalances();

    return rows.map((row) => ({
      sellerId: row.sellerId,
      sellerName: row.sellerName,
      ...toAmounts(row),
    }));
  }

  /**
   * One seller's statement: their balance and a page of their ledger.
   *
   * Takes a seller id the caller has already established from the session —
   * the seller module's `requireSeller` — and never one from the request.
   */
  async statement(sellerId: string, query: Record<string, unknown> = {}): Promise<SellerStatement> {
    const page = whole(query.page, 1, MAX_PAGE);
    const limit = whole(query.limit, STATEMENT_PAGE_SIZE, MAX_STATEMENT_PAGE_SIZE);
    const [[row], entries] = await Promise.all([
      this.repository.sellerBalances(sellerId),
      this.repository.statementEntries(sellerId, page, limit),
    ]);
    const summary = toAmounts(row);

    return {
      summary,
      nextReleaseAt: entries.nextReleaseAt === null ? null : new Date(entries.nextReleaseAt).toISOString(),
      items: entries.items.map((entry) => ({
        id: entry.id,
        entryType: entry.entryType,
        amountPaise: paise(entry.amountPaise),
        grossPaise: entry.grossPaise === null ? null : paise(entry.grossPaise),
        commissionPaise: entry.commissionPaise === null ? null : paise(entry.commissionPaise),
        orderCode: entry.orderCode,
        note: entry.note,
        createdAt: entry.createdAt.toISOString(),
      })),
      total: entries.total,
      page,
      limit,
    };
  }


  /**
   * The orders somebody works from when settling up by hand: net of refunds,
   * payouts and adjustments, optionally for one seller, a page at a time.
   */
  async due(query: Record<string, unknown> = {}): Promise<PayoutDuePage> {
    const sellerId =
      query.sellerId === undefined ? undefined : String(query.sellerId).toLowerCase();
    if (sellerId !== undefined && !UUID.test(sellerId)) {
      throw new BadRequestError('INVALID_FILTER', 'sellerId must be a seller id.');
    }
    const page = whole(query.page, 1, MAX_PAGE);

    const { items, total, owedBackPaise } = await this.repository.dueForRelease({ sellerId, page });

    return {
      items: items.map((row) => ({
        orderCode: row.orderCode,
        sellerId: row.sellerId,
        sellerName: row.sellerName,
        amountPaise: paise(row.amountPaise),
        grossPaise: paise(row.grossPaise),
        commissionPaise: paise(row.commissionPaise),
        refundedPaise: paise(row.refundedPaise),
        deliveredAt: row.deliveredAt?.toISOString() ?? null,
        releaseAt: row.releaseAt?.toISOString() ?? null,
      })),
      total,
      owedBackPaise,
      page,
      limit: DUE_PAGE_SIZE,
    };
  }

  /**
   * Records money sent to a seller by bank transfer.
   *
   * `replayed` is true when this payout id was already recorded: the batch is
   * returned as it was and nothing is written, so a retried request after a
   * dropped connection cannot pay anybody twice.
   */
  async record(body: unknown, adminId: string): Promise<{ replayed: boolean; batch: PayoutBatch }> {
    const parsed = zPayoutRequest.safeParse(body);
    const codes = parsed.success ? parsed.data.orderCodes.map((code) => code.trim()) : [];
    const reference = parsed.success ? parsed.data.reference.trim() : '';
    if (!parsed.success || new Set(codes).size !== codes.length || reference.length < 4) {
      throw new BadRequestError(
        'INVALID_PAYOUT',
        'A payout needs a payout id, a seller, one to 200 different order codes, the bank reference and the amount sent in whole paise.',
      );
    }

    // Postgres hands uuids back in lower case; compare like with like.
    const result = await this.repository.recordPayout({
      ...parsed.data,
      payoutId: parsed.data.payoutId.toLowerCase(),
      sellerId: parsed.data.sellerId.toLowerCase(),
      orderCodes: codes,
      reference,
      adminId,
    });
    if (!result.ok) throw new ConflictError(result.refusal, result.detail);

    return {
      replayed: result.replayed,
      batch: { ...result.batch, recordedAt: result.batch.recordedAt.toISOString() },
    };
  }

  async history(query: Record<string, unknown> = {}): Promise<PayoutHistoryPage> {
    const sellerId =
      query.sellerId === undefined || query.sellerId === ''
        ? undefined
        : String(query.sellerId).toLowerCase();
    if (sellerId !== undefined && !UUID.test(sellerId)) {
      throw new BadRequestError('INVALID_FILTER', 'sellerId must be a seller id.');
    }
    const page = whole(query.page, 1, MAX_PAGE);
    const limit = whole(query.limit, 25, 100);
    if (!this.repository.payoutHistory) {
      return { items: [], total: 0, page, limit };
    }

    const { items, total } = await this.repository.payoutHistory({ sellerId, page, limit });
    return {
      items: items.map((row) => ({
        ...row,
        recordedAt: row.recordedAt.toISOString(),
      })),
      total,
      page,
      limit,
    };
  }
}
