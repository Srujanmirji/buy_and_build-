import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  uniqueIndex,
  index,
  integer,
  pgSchema,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { offers, skus } from '../catalogue/catalogue.schema.js';
import { pincodes } from '../geo/geo.schema.js';
import { sellers, users } from '../identity/identity.schema.js';

export const ordersSchema = pgSchema('orders');

/**
 * Whether buyers can order materials, set by the head admin.
 *
 * One row, like premium.settings: `id` is fixed true by a CHECK. Closed until
 * somebody opens it: while closed the website keeps a cart, says delivery is
 * coming soon, and sends the cart to the sellers as enquiries.
 */
export const orderingSettings = ordersSchema.table(
  'ordering_settings',
  {
    id: boolean('id').default(true).primaryKey(),
    isOpen: boolean('is_open').notNull().default(false),
    updatedBy: uuid('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check('ordering_settings_id_check', sql`${table.id}`)],
);

/**
 * Where an order's money is.
 *
 * Separate from order_status, which is about fulfilment. An order can be paid
 * and undelivered, or delivered and unpaid (cash on site) — collapsing the two
 * into one column is how a delivered order gets treated as a settled one.
 */
export const paymentStatus = ordersSchema.enum('payment_status', [
  'unpaid',
  'pending',
  'paid',
  'failed',
  'refunded',
]);

export const deliveryConfirmation = ordersSchema.enum('delivery_confirmation', [
  'otp',
  'photo',
]);

export const orderStatus = ordersSchema.enum('order_status', [
  'placed',
  'confirmed',
  'dispatched',
  'delivered',
  'cancelled',
]);

/**
 * A placed order.
 *
 * The totals are stored rather than derived, which is the opposite of the
 * referral ledger's rule — deliberately. A balance is a live figure and must
 * always equal the sum of its entries. An order is a historical document: what
 * this customer agreed to pay on this day, at that day's prices and that day's
 * tax rate. Recomputing it later from a catalogue that has since changed would
 * quietly rewrite an invoice.
 *
 * The arithmetic is still checked, just at write time rather than read time —
 * see `orders_total_is_sum_of_parts`.
 */
export const orders = ordersSchema.table(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderCode: text('order_code').notNull().unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    status: orderStatus('status').notNull().default('placed'),

    deliveryName: text('delivery_name').notNull(),
    deliveryPhone: text('delivery_phone').notNull(),
    deliveryPincode: text('delivery_pincode')
      .notNull()
      .references(() => pincodes.pincode),
    deliveryAddress: text('delivery_address').notNull(),
    deliverySlot: text('delivery_slot').notNull(),

    /**
     * Whose order this is, because a cart holds one seller at a time.
     *
     * Kept on the order as well as on every line: every payout question starts
     * with "which orders were mine", and answering it by joining through the
     * lines and hoping they agree is how a seller gets paid for somebody
     * else's cement. Null is the platform's own stock.
     */
    sellerId: uuid('seller_id').references(() => sellers.id),

    subtotalPaise: bigint('subtotal_paise', { mode: 'bigint' }).notNull(),
    gstPaise: bigint('gst_paise', { mode: 'bigint' }).notNull(),
    deliveryPaise: bigint('delivery_paise', { mode: 'bigint' }).notNull(),
    totalPaise: bigint('total_paise', { mode: 'bigint' }).notNull(),

    paymentStatus: paymentStatus('payment_status').notNull().default('unpaid'),
    /**
     * The payment gateway's identifiers (Cashfree today), kept so a payment
     * can be traced back to a dashboard entry when a customer disputes one.
     * The gateway order is opened before the customer pays; the payment id
     * only exists afterwards.
     */
    gatewayOrderId: text('gateway_order_id'),
    gatewayPaymentId: text('gateway_payment_id'),
    paidAt: timestamp('paid_at', { withTimezone: true }),

    /**
     * Who is carrying it, and how far it has got.
     *
     * Before this the status enum held `dispatched`, `delivered` and
     * `cancelled` and nothing in the codebase ever wrote any of them — only
     * `confirmed`, set by the payment. An order could be paid for and then
     * never move again, which is also why no seller could ever be paid: the
     * hold cannot start until something records that the goods arrived.
     */
    driverId: uuid('driver_id').references(() => users.id),
    dispatchedAt: timestamp('dispatched_at', { withTimezone: true }),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),

    /**
     * The code the customer reads off their order and gives to the driver.
     *
     * Generated at dispatch rather than at payment, so it does not sit around
     * being guessable for days before it means anything. Stored as it is
     * because the customer has to be shown it — it is proof of handover, not a
     * credential, and the order it belongs to is already owner-scoped.
     */
    deliveryCode: text('delivery_code'),
    /**
     * Wrong codes tried, and when guessing may start again. Five wrong lock
     * the code for an hour; the right one clears the count. Kept on the row,
     * not in a per-process rate limiter, so it holds across every worker.
     */
    deliveryCodeAttempts: integer('delivery_code_attempts').notNull().default(0),
    deliveryCodeLockedUntil: timestamp('delivery_code_locked_until', { withTimezone: true }),

    /**
     * How delivery was proven. These are not equally strong and the difference
     * decides damage claims: `otp` means the customer was there and
     * acknowledged receipt; `photo` means the goods were left per their
     * instructions and nobody acknowledged anything, so a later claim rests
     * entirely on one photograph taken by our own driver.
     */
    /**
     * When the seller's share may be paid out. Null until delivered.
     *
     * Stamped at delivery from the hold period then in force, rather than
     * worked out when somebody asks. If it were derived, lengthening the hold
     * from three days to five would make money that was already payable
     * un-payable again — the same reason an order line snapshots its
     * commission rate instead of reading today's.
     *
     * It lives here rather than on the ledger entry because that table is
     * append-only: a row there cannot be given a date it did not have when it
     * was written.
     */
    payoutReleaseAt: timestamp('payout_release_at', { withTimezone: true }),
    deliveryConfirmation: deliveryConfirmation('delivery_confirmation'),

    /**
     * The checkout attempt this order came from, sent by the client. A retry
     * after a dropped connection carries the same key and gets this order back
     * instead of a second one. Null for clients that do not send one.
     */
    idempotencyKey: text('idempotency_key'),

    placedAt: timestamp('placed_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('orders_subtotal_paise_check', sql`${table.subtotalPaise} > 0`),
    check('orders_gst_paise_check', sql`${table.gstPaise} >= 0`),
    check('orders_delivery_paise_check', sql`${table.deliveryPaise} >= 0`),
    /**
     * The displayed breakdown must add up to the amount charged. A total a
     * rupee off from its own parts is the fastest way to lose a customer at
     * checkout, and the cheapest place to catch it is here — one constraint
     * covering every code path that will ever write an order.
     */
    check(
      'orders_total_is_sum_of_parts',
      sql`${table.totalPaise} = ${table.subtotalPaise} + ${table.gstPaise} + ${table.deliveryPaise}`,
    ),
    // Empty once the buyer deletes their account (orders/account-erasure.ts).
    check(
      'orders_delivery_phone_check',
      sql`${table.deliveryPhone} ~ '^[6-9][0-9]{9}$' or ${table.deliveryPhone} = ''`,
    ),
    index('orders_by_user_idx').on(table.userId, table.placedAt.desc()),
    // A seller's order list, newest first.
    index('orders_by_seller_idx').on(table.sellerId, table.placedAt.desc()),
    uniqueIndex('orders_one_order_per_attempt_idx')
      .on(table.userId, table.idempotencyKey)
      .where(sql`${table.idempotencyKey} is not null`),
    // Payment confirmation finds the order by this. Unique: each id is the order code plus a
    // random suffix (orders.service.ts).
    uniqueIndex('orders_by_gateway_order_idx')
      .on(table.gatewayOrderId)
      .where(sql`${table.gatewayOrderId} is not null`),
    // One gateway payment settles one order. Without this a replayed callback
    // could mark a second order paid with the same payment.
    uniqueIndex('orders_one_order_per_payment_idx')
      .on(table.gatewayPaymentId)
      .where(sql`${table.gatewayPaymentId} is not null`),
    check(
      'orders_paid_needs_evidence',
      sql`${table.paymentStatus} <> 'paid'
        or (${table.gatewayPaymentId} is not null and ${table.paidAt} is not null)`,
    ),
  ],
);

/**
 * Paid and not yet delivered: a driver's work, and the admin Deliveries list.
 * An unpaid order is not a job: nobody has bought those goods yet.
 */
export const PAID_AND_MOVING = and(
  eq(orders.paymentStatus, 'paid'),
  inArray(orders.status, ['confirmed', 'dispatched']),
);

/**
 * One line of an order, with the price frozen at the moment it was placed.
 *
 * Everything here except `skuId` and `quantity` is a snapshot. The catalogue
 * will be repriced, renamed and eventually delisted; none of that may reach
 * back and alter what someone was already charged. Joining to `catalogue.skus`
 * for the price at display time would do exactly that.
 */
export const orderItems = ordersSchema.table(
  'order_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    skuId: uuid('sku_id')
      .notNull()
      .references(() => skus.id),
    /**
     * Whose terms were bought, not just what.
     *
     * The product alone cannot say which price was agreed to once more than
     * one seller stocks it, so the request names the offer and this records
     * which one billed.
     */
    offerId: uuid('offer_id')
      .notNull()
      .references(() => offers.id),
    /** Null for the platform's own stock, which owes nobody. */
    sellerId: uuid('seller_id').references(() => sellers.id),

    skuCode: text('sku_code').notNull(),
    name: text('name').notNull(),
    unit: text('unit').notNull(),
    unitPricePaise: bigint('unit_price_paise', { mode: 'bigint' }).notNull(),
    gstRateBp: smallint('gst_rate_bp').notNull(),
    quantity: integer('quantity').notNull(),
    lineSubtotalPaise: bigint('line_subtotal_paise', { mode: 'bigint' }).notNull(),
    lineGstPaise: bigint('line_gst_paise', { mode: 'bigint' }).notNull(),
    /**
     * The platform's cut, snapshotted exactly as the GST rate is.
     *
     * A seller's rate will change. When it does it must apply to the next
     * order and never rewrite one already placed — a seller who is told he
     * earned one figure last month and a different one today has no reason to
     * believe either.
     *
     * Zero on the platform's own stock: there is no commission on selling to
     * yourself.
     */
    commissionBp: smallint('commission_bp').notNull().default(0),
    commissionPaise: bigint('commission_paise', { mode: 'bigint' })
      .notNull()
      .default(sql`0`),
  },
  (table) => [
    check('order_items_quantity_check', sql`${table.quantity} > 0`),
    check('order_items_unit_price_paise_check', sql`${table.unitPricePaise} > 0`),
    check('order_items_gst_rate_bp_check', sql`${table.gstRateBp} between 0 and 10000`),
    check(
      'order_items_line_subtotal_is_price_times_quantity',
      sql`${table.lineSubtotalPaise} = ${table.unitPricePaise} * ${table.quantity}`,
    ),
    check('order_items_commission_bp_check', sql`${table.commissionBp} between 0 and 10000`),
    /**
     * The platform cannot keep more than the goods were sold for. Not the
     * exact arithmetic — that is rounded per line in the service — but it is
     * the bound that catches a rate applied to the wrong number.
     */
    check(
      'order_items_commission_within_line',
      sql`${table.commissionPaise} between 0 and ${table.lineSubtotalPaise}`,
    ),
    index('order_items_by_seller_idx').on(table.sellerId),
    index('order_items_by_order_idx').on(table.orderId),
  ],
);

/** Where a refund stands: asked for, money back, or refused. */
export const refundStatus = ordersSchema.enum('refund_status', ['pending', 'succeeded', 'failed']);

/**
 * Money given back on an order, through Cashfree.
 *
 * One row per refund asked for, never edited except to settle it. Partial
 * refunds are separate rows, so how much went back is a sum, not a number
 * somebody typed. The total can never pass what the order was paid: the row
 * that asks for a refund is written while the order row is locked, after
 * adding up every refund not refused.
 */
export const refunds = ordersSchema.table(
  'refunds',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id),
    /** Ours, sent to Cashfree, which refuses one it has seen: a retry cannot pay twice. */
    refundId: text('refund_id').notNull(),
    amountPaise: bigint('amount_paise', { mode: 'bigint' }).notNull(),
    reason: text('reason').notNull(),
    status: refundStatus('status').notNull().default('pending'),
    /** Cashfree's id for it, once Cashfree has answered. */
    cfRefundId: text('cf_refund_id'),
    /** Cashfree's words, when a refund is refused. */
    failureReason: text('failure_reason'),
    requestedBy: uuid('requested_by')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    settledAt: timestamp('settled_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('refunds_refund_id_idx').on(table.refundId),
    index('refunds_by_order_idx').on(table.orderId),
    // The reconciler looks only at refunds still waiting on Cashfree.
    index('refunds_pending_idx')
      .on(table.createdAt)
      .where(sql`${table.status} = 'pending'`),
    check('refunds_amount_positive', sql`${table.amountPaise} > 0`),
    check(
      'refunds_settled_when_final',
      sql`(${table.status} = 'pending') = (${table.settledAt} is null)`,
    ),
  ],
);

/** Why a payment Cashfree took could not be applied to its order. */
export const unappliedReason = ordersSchema.enum('unapplied_reason', [
  /** Paid after the order was cancelled: the expiry, or the buyer's own cancel, got there first. */
  'order_cancelled',
  /** Paid on a Cashfree order an earlier "Pay" attempt opened, since replaced by a newer one. */
  'earlier_attempt',
  /** Paid a different amount from the order's total. */
  'amount_mismatch',
  /** A second successful payment on an order already paid. */
  'second_payment',
]);

/** Where an unapplied payment stands: waiting for staff, being refunded, refunded, or handled another way. */
export const unappliedStatus = ordersSchema.enum('unapplied_status', [
  'open',
  'refunding',
  'refunded',
  'resolved',
]);

/**
 * Money Cashfree took that no order could take.
 *
 * Before this, such a payment was a log line saying "refund it by hand",
 * written again every time it was reported, with nothing in the database and
 * nobody told. Now it is one row per Cashfree payment, which staff refund or
 * resolve from the admin page, and the buyer is told once.
 *
 * Kept apart from `refunds`, which belongs to orders that were paid: an order
 * never paid has nothing refundable there, no seller share to take back and
 * no seller to tell.
 */
export const unappliedPayments = ordersSchema.table(
  'unapplied_payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** The Cashfree order the money was paid on; a refund goes back through this one. */
    gatewayOrderId: text('gateway_order_id').notNull(),
    gatewayPaymentId: text('gateway_payment_id').notNull(),
    /** Null only when the Cashfree order names no order we have. */
    orderId: uuid('order_id').references(() => orders.id),
    amountPaise: bigint('amount_paise', { mode: 'bigint' }).notNull(),
    reason: unappliedReason('reason').notNull(),
    status: unappliedStatus('status').notNull().default('open'),
    /** Ours, sent to Cashfree; a new one for each attempt, so a refused one can be tried again. */
    refundId: text('refund_id'),
    refundAttempts: smallint('refund_attempts').notNull().default(0),
    cfRefundId: text('cf_refund_id'),
    /** Cashfree's words for the last refund it refused; cleared when one is sent again. */
    refundFailure: text('refund_failure'),
    /** Required to resolve without a refund here: what was done instead. */
    resolutionNote: text('resolution_note'),
    handledBy: uuid('handled_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    settledAt: timestamp('settled_at', { withTimezone: true }),
  },
  (table) => [
    // One row per payment: a webhook delivered twice, or a buyer pressing
    // confirm again, finds the row already there.
    uniqueIndex('unapplied_payments_payment_idx').on(table.gatewayPaymentId),
    uniqueIndex('unapplied_payments_refund_id_idx')
      .on(table.refundId)
      .where(sql`${table.refundId} is not null`),
    // The admin list and the refund reconciler read only what is still open.
    index('unapplied_payments_active_idx')
      .on(table.createdAt)
      .where(sql`${table.status} in ('open', 'refunding')`),
    check('unapplied_payments_amount_positive', sql`${table.amountPaise} > 0`),
    check(
      'unapplied_payments_refund_named',
      sql`${table.status} not in ('refunding', 'refunded') or ${table.refundId} is not null`,
    ),
    check(
      'unapplied_payments_resolved_explained',
      sql`${table.status} <> 'resolved'
        or (${table.resolutionNote} is not null and ${table.handledBy} is not null)`,
    ),
    check(
      'unapplied_payments_settled_when_final',
      sql`(${table.status} in ('refunded', 'resolved')) = (${table.settledAt} is not null)`,
    ),
  ],
);

/** Where a seller has got to with an enquiry. Theirs to set; the buyer never sees it. */
export const enquiryStatus = ordersSchema.enum('enquiry_status', ['new', 'called', 'closed']);

/**
 * A buyer asking a seller to call back about materials, while ordering is
 * switched off. One row per seller asked: a buyer who picks three sellers
 * makes three rows, so each seller's list and status are their own.
 *
 * The buyer's name and phone are not copied here. The seller's list reads
 * them from the account when it is opened, so deleting the account (which
 * deletes these rows) leaves nothing behind.
 *
 * A list of several products is one row per product and seller. Rows of one
 * send share `created_at`, the transaction's start, which is how they are put
 * back together. `sku_code` is null for a general enquiry from a seller's card.
 *
 * No unique rule stops a repeat: the same thing may be asked again after a few
 * days. Every writer must lock the buyer's row first and look for recent rows,
 * as `sendMaterialEnquiries` does.
 */
export const materialEnquiries = ordersSchema.table(
  'material_enquiries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    sellerId: uuid('seller_id')
      .notNull()
      .references(() => sellers.id),
    /** Null for a general enquiry. A code, not a key: the product may be renamed or withdrawn. */
    skuCode: text('sku_code'),
    /** As it was named when asked, for the same reason as on an order line. */
    productName: text('product_name'),
    unit: text('unit'),
    quantity: integer('quantity'),
    pincode: text('pincode').notNull(),
    message: text('message'),
    status: enquiryStatus('status').notNull().default('new'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // A seller's list, newest first.
    index('material_enquiries_by_seller_idx').on(table.sellerId, table.createdAt.desc()),
    // The daily cap counts one buyer's recent enquiries.
    index('material_enquiries_by_user_idx').on(table.userId, table.createdAt.desc()),
    check('material_enquiries_quantity_positive', sql`${table.quantity} is null or ${table.quantity} > 0`),
    check('material_enquiries_pincode_format', sql`${table.pincode} ~ '^[1-9][0-9]{5}$'`),
    check(
      'material_enquiries_message_length',
      sql`${table.message} is null or char_length(${table.message}) <= 500`,
    ),
  ],
);
