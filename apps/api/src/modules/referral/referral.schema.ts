import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from '../identity/identity.schema.js';

export const referralSchema = pgSchema('referral');

export const ledgerEntryType = referralSchema.enum('ledger_entry_type', [
  'earn',
  'reversal',
  'withdrawal',
  // A rejected withdrawal returns the points. It cannot reuse 'earn' — that
  // type means "a listing was approved", so it is held to the configured award
  // amount and must name the listing that earned it. It cannot be a negative
  // 'withdrawal' either. Without its own type there is no way to say this.
  'refund',
]);

export const withdrawalStatus = referralSchema.enum('withdrawal_status', [
  'requested',
  'paid',
  'rejected',
]);

export const listingKind = referralSchema.enum('listing_kind', ['property', 'service']);

export const agents = referralSchema.table(
  'agents',
  {
    code: text('code').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id),
    agentName: text('agent_name').notNull(),
    isApproved: boolean('is_approved').notNull().default(false),
    isRemoved: boolean('is_removed').notNull().default(false),
    isRedemptionBlocked: boolean('is_redemption_blocked').notNull().default(false),
    payoutAccountName: text('payout_account_name'),
    // Never written: from before payouts were real. The number now lives only
    // sealed, in payout_account_enc (payout-account.ts). Dropped once production
    // is confirmed empty.
    payoutAccountNumber: text('payout_account_number'),
    payoutIfsc: text('payout_ifsc'),
    payoutAccountEnc: text('payout_account_enc'),
    payoutAccountLast4: text('payout_account_last4'),
    payoutDetailsUpdatedAt: timestamp('payout_details_updated_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('agents_code_check', sql`${table.code} ~ '^[A-Z0-9]{4,16}$'`),
    check('agents_payout_ifsc_check', sql`${table.payoutIfsc} ~ '^[A-Z]{4}0[A-Z0-9]{6}$'`),
    check('agents_payout_account_last4_check', sql`${table.payoutAccountLast4} ~ '^[0-9]{4}$'`),
    // All of an account, or none of it: a payout can never go to half a record.
    check(
      'agents_payout_details_whole_check',
      sql`(${table.payoutAccountEnc} is null) = (${table.payoutAccountLast4} is null)
        and (${table.payoutAccountEnc} is null) = (${table.payoutAccountName} is null)
        and (${table.payoutAccountEnc} is null) = (${table.payoutIfsc} is null)`,
    ),
  ],
);

export const settings = referralSchema.table(
  'settings',
  {
    id: boolean('id').default(true).primaryKey(),
    pointsPerApprovedListing: integer('points_per_approved_listing').notNull().default(400),
    withdrawalThresholdPoints: integer('withdrawal_threshold_points').notNull().default(2000),
    isRedemptionPausedGlobally: boolean('is_redemption_paused_globally').notNull().default(false),
    updatedBy: uuid('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('settings_id_check', sql`${table.id}`),
    check('settings_points_per_approved_listing_check', sql`${table.pointsPerApprovedListing} > 0`),
    check(
      'settings_withdrawal_threshold_points_check',
      sql`${table.withdrawalThresholdPoints} >= 0`,
    ),
  ],
);

export const withdrawals = referralSchema.table(
  'withdrawals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agentCode: text('agent_code')
      .notNull()
      .references(() => agents.code),
    points: integer('points').notNull(),
    status: withdrawalStatus('status').notNull().default('requested'),
    note: text('note'),
    settledBy: uuid('settled_by').references(() => users.id),
    requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
    settledAt: timestamp('settled_at', { withTimezone: true }),
    // The account this withdrawal is paid to, copied when it is requested so a
    // later change cannot redirect it. The sealed number is cleared once it is
    // settled; the rest, with the bank's reference, is the payment record.
    payoutName: text('payout_name'),
    payoutLast4: text('payout_last4'),
    payoutIfsc: text('payout_ifsc'),
    payoutAccountEnc: text('payout_account_enc'),
    transferReference: text('transfer_reference'),
  },
  (table) => [
    check('withdrawals_points_check', sql`${table.points} > 0`),
    check(
      'withdrawals_payout_account_cleared_check',
      sql`${table.status} = 'requested' or ${table.payoutAccountEnc} is null`,
    ),
    check('withdrawals_payout_last4_check', sql`${table.payoutLast4} ~ '^[0-9]{4}$'`),
    check(
      'withdrawals_transfer_reference_check',
      sql`char_length(${table.transferReference}) between 4 and 64`,
    ),
    index('withdrawals_agent_idx').on(table.agentCode, table.requestedAt.desc().nullsFirst()),
    index('withdrawals_queue_idx')
      .on(table.requestedAt)
      .where(sql`${table.status} = 'requested'`),
  ],
);

export const ledgerEntries = referralSchema.table(
  'ledger_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    agentCode: text('agent_code')
      .notNull()
      .references(() => agents.code),
    entryType: ledgerEntryType('entry_type').notNull(),
    points: integer('points').notNull(),
    listingId: uuid('listing_id'),
    listingKind: listingKind('listing_kind'),
    referredUserId: uuid('referred_user_id').references(() => users.id),
    withdrawalId: uuid('withdrawal_id').references(() => withdrawals.id),
    reversesEntryId: uuid('reverses_entry_id'),
    note: text('note').notNull(),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({ columns: [table.reversesEntryId], foreignColumns: [table.id] }),
    check('ledger_entries_points_check', sql`${table.points} <> 0`),
    check('earn_is_positive', sql`${table.entryType} <> 'earn' or ${table.points} > 0`),
    check('reversal_is_negative', sql`${table.entryType} <> 'reversal' or ${table.points} < 0`),
    check('withdrawal_is_negative', sql`${table.entryType} <> 'withdrawal' or ${table.points} < 0`),
    check(
      'award_names_its_listing',
      sql`${table.entryType} <> 'earn'
        or (${table.listingId} is not null
          and ${table.listingKind} is not null
          and ${table.referredUserId} is not null)`,
    ),
    check(
      'reversal_names_its_award',
      sql`${table.entryType} <> 'reversal' or ${table.reversesEntryId} is not null`,
    ),
    check(
      'withdrawal_names_its_request',
      sql`${table.entryType} <> 'withdrawal' or ${table.withdrawalId} is not null`,
    ),
    check(
      'reverses_only_on_reversal',
      sql`${table.entryType} = 'reversal' or ${table.reversesEntryId} is null`,
    ),
    check('refund_is_positive', sql`${table.entryType} <> 'refund' or ${table.points} > 0`),
    check(
      'refund_names_its_request',
      sql`${table.entryType} <> 'refund' or ${table.withdrawalId} is not null`,
    ),
    check(
      'withdrawal_id_only_on_withdrawal',
      sql`${table.entryType} in ('withdrawal', 'refund') or ${table.withdrawalId} is null`,
    ),
    // At most one refund per request, so a rejected withdrawal cannot be
    // refunded twice.
    uniqueIndex('ledger_one_refund_per_withdrawal_idx')
      .on(table.withdrawalId)
      .where(sql`${table.entryType} = 'refund'`),
    uniqueIndex('ledger_one_reversal_per_award_idx')
      .on(table.reversesEntryId)
      .where(sql`${table.reversesEntryId} is not null`),
    index('ledger_agent_idx').on(table.agentCode, table.createdAt.desc().nullsFirst()),
    uniqueIndex('ledger_one_award_per_listing_idx')
      .on(table.listingId, table.listingKind)
      .where(sql`${table.entryType} = 'earn'`),
  ],
);

export const agentBalances = referralSchema.view('agent_balances', {
  code: text('code').notNull(),
  agentName: text('agent_name').notNull(),
  isApproved: boolean('is_approved').notNull(),
  isRemoved: boolean('is_removed').notNull(),
  isRedemptionBlocked: boolean('is_redemption_blocked').notNull(),
  balancePoints: bigint('balance_points', { mode: 'bigint' }).notNull(),
  lifetimeEarnedPoints: bigint('lifetime_earned_points', { mode: 'bigint' }).notNull(),
  approvedListings: bigint('approved_listings', { mode: 'bigint' }).notNull(),
}).as(sql`
    select
      a.code,
      a.agent_name,
      a.is_approved,
      a.is_removed,
      a.is_redemption_blocked,
      coalesce(sum(l.points), 0)::bigint as balance_points,
      coalesce(sum(l.points) filter (where l.points > 0), 0)::bigint as lifetime_earned_points,
      count(*) filter (where l.entry_type = 'earn') as approved_listings
    from referral.agents a
    left join referral.ledger_entries l on l.agent_code = a.code
    group by a.code
  `);
