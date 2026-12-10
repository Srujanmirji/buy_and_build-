import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  pgSchema,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { orders, refunds } from '../orders/orders.schema.js';
import { sellers, users } from '../identity/identity.schema.js';

export const payoutsSchema = pgSchema('payouts');

export const payoutEntryType = payoutsSchema.enum('payout_entry_type', [
  /** A customer paid for an order. The seller's share is owed from here. */
  'sale',
  /** Money actually sent to the seller. Negative. */
  'payout',
  /** A correction made by hand, which must say why. Either sign. */
  'adjustment',
  /**
   * The seller's share of money given back to the buyer. Negative. Shared pro
   * rata: the platform gives back the same fraction of its commission.
   */
  'refund',
]);

/**
 * The value 'refund' is compared as text in the checks below. drizzle-kit runs
 * every pending migration in one transaction, and Postgres refuses to use an
 * enum value in the transaction that added it.
 */
const isRefund = (column: unknown) => sql`${column}::text = 'refund'`;

/**
 * What each seller is owed, and what the platform kept.
 *
 * Append-only, the same shape the referral ledger already uses: a balance is
 * `sum(amount_paise)` over the entries rather than a number anybody can set. A
 * stored balance is a number that drifts from the events behind it, and by the
 * time somebody notices there is no way to tell which was right.
 *
 * An entry is written when the customer **pays**, not when the order is placed.
 * A seller shown money he is owed for an order nobody has paid for will ask for
 * it, and being told the figure was provisional is worse than never showing it.
 *
 * The platform's own stock writes nothing here. There is nobody to owe.
 *
 * This is needed whether or not automatic payouts are live. Until they are, payments
 * arrive whole and somebody settles up by hand against these rows; once they are,
 * this is what the split reconciles against.
 */
export const ledgerEntries = payoutsSchema.table(
  'ledger_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sellerId: uuid('seller_id')
      .notNull()
      .references(() => sellers.id),
    entryType: payoutEntryType('entry_type').notNull(),
    /**
     * Signed integer paise, from the seller's side of the ledger: what a sale
     * put in, what a payout took out.
     *
     * One signed column rather than a pair of credit and debit columns —
     * summing one column cannot disagree with itself, and two columns
     * eventually do.
     */
    amountPaise: bigint('amount_paise', { mode: 'bigint' }).notNull(),
    /**
     * What the customer paid and what the platform kept, on a sale.
     *
     * Recorded beside the amount rather than derived from it, because the
     * commission rate that produced it lives on the order line and rates
     * change. A seller asking "why is this ₹9,125 less than the invoice"
     * deserves an answer from one row.
     */
    grossPaise: bigint('gross_paise', { mode: 'bigint' }),
    commissionPaise: bigint('commission_paise', { mode: 'bigint' }),
    orderId: uuid('order_id').references(() => orders.id),
    /**
     * On a refund entry, the refund it records: `orders.refunds.id`, not the
     * client's refund id. Unique, so a refund settled twice is counted once.
     */
    refundId: uuid('refund_id').references(() => refunds.id),
    note: text('note').notNull(),
    /**
     * The batch a payout, or the adjustment that netted money owed back into
     * it, was recorded in: the admin's own id for the request, so a replay
     * finds what it already wrote.
     */
    payoutBatchId: uuid('payout_batch_id'),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('payouts_sale_is_positive', sql`${table.entryType} <> 'sale' or ${table.amountPaise} > 0`),
    check(
      'payouts_payout_is_negative',
      sql`${table.entryType} <> 'payout' or ${table.amountPaise} < 0`,
    ),
    /**
     * A sale that cannot name its order cannot be checked against anything,
     * and the whole point of this table is that a seller can check it.
     */
    check(
      'payouts_sale_names_its_order',
      sql`${table.entryType} <> 'sale'
        or (${table.orderId} is not null
          and ${table.grossPaise} is not null
          and ${table.commissionPaise} is not null)`,
    ),
    check(
      'payouts_commission_within_gross',
      sql`${table.commissionPaise} is null
        or ${table.grossPaise} is null
        or ${table.commissionPaise} between 0 and ${table.grossPaise}`,
    ),
    /** A correction nobody explained is a correction nobody can audit. */
    check(
      'payouts_adjustment_says_why',
      sql`${table.entryType} <> 'adjustment' or length(btrim(${table.note})) >= 10`,
    ),
    check('payouts_refund_is_negative', sql`not ${isRefund(table.entryType)} or ${table.amountPaise} < 0`),
    /**
     * A refund entry names its order and its refund, and says what the buyer
     * got back (`gross_paise`) and how much commission the platform returned
     * (`commission_paise`), so the seller can check it from one row.
     */
    check(
      'payouts_refund_names_its_refund',
      sql`not ${isRefund(table.entryType)}
        or (${table.orderId} is not null
          and ${table.refundId} is not null
          and ${table.grossPaise} is not null
          and ${table.commissionPaise} is not null)`,
    ),
    /**
     * The database's own guard against paying an order twice: one payout row
     * per order, whatever the service checks first.
     */
    uniqueIndex('payouts_one_payout_per_order_idx')
      .on(table.orderId)
      .where(sql`${table.entryType} = 'payout'`),
    index('payouts_by_batch_idx')
      .on(table.payoutBatchId)
      .where(sql`${table.payoutBatchId} is not null`),
    uniqueIndex('payouts_one_entry_per_refund_idx')
      .on(table.refundId)
      .where(sql`${table.refundId} is not null`),
    index('payouts_by_seller_idx').on(table.sellerId, table.createdAt.desc()),
    index('payouts_by_order_idx').on(table.orderId),
  ],
);


/**
 * How long the platform holds a seller's money after delivery.
 *
 * One row, the same shape as `referral.settings` and `premium.settings`: `id`
 * is a boolean fixed true by a CHECK, so a second row cannot exist and "the
 * settings" is always this row.
 *
 * A setting rather than a constant because the client had not decided between
 * two days and three, and the work could not wait for him — a hardcoded number
 * would mean a deploy to change his mind, and nothing else here needs one.
 *
 * Changing it moves **future** deliveries only. Each delivery stamps its own
 * release date, for the same reason an order line snapshots its commission
 * rate: money already promised for a date must not move because somebody
 * edited a setting afterwards.
 */
export const settings = payoutsSchema.table(
  'settings',
  {
    id: boolean('id').default(true).primaryKey(),
    /**
     * Days from delivery until the seller's share may be paid out.
     *
     * Zero is allowed and means release on delivery — a real choice, not a
     * mistake, for a seller trusted enough to skip the damage window.
     */
    holdDays: smallint('hold_days').notNull().default(3),
    updatedBy: uuid('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('payouts_settings_id_check', sql`${table.id}`),
    // A hold longer than a season is somebody having typed 300 for 30.
    check('payouts_settings_hold_days_check', sql`${table.holdDays} between 0 and 90`),
  ],
);
