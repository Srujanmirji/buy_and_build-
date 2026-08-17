import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { agents, ledgerEntries, settings } from '../referral/referral.schema.js';
import { listings } from './estate.schema.js';

export interface NewListing {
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

const SELECT_LISTING = {
  id: listings.id,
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
      })
      .returning(SELECT_LISTING);

    if (!row) throw new Error('Listing insert returned no row');
    return row;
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
  ) {
    const [row] = await this.database
      .update(listings)
      .set({
        status,
        reviewedBy,
        reviewerFeedback,
        reviewedAt: new Date(),
      })
      .where(eq(listings.id, id))
      .returning(SELECT_LISTING);

    return row ?? null;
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
