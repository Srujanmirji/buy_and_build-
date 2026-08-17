import type {
  Listing,
  ModerateListingRequest,
  ModerationResult,
  SubmitListingRequest,
} from '@buybuild/contracts/types';

import { BadRequestError, NotFoundError } from '../../src/http/app-error.js';
import type { EstateRepository } from './estate.repository.js';

type Repository = Pick<
  EstateRepository,
  | 'awardForApprovedListing'
  | 'create'
  | 'findAwaitingReview'
  | 'listForUser'
  | 'listAwaitingReview'
  | 'setModerationResult'
>;

type Row = Awaited<ReturnType<EstateRepository['create']>>;

function toListing(row: Row): Listing {
  return {
    id: row.id,
    listingCode: row.listingCode,
    title: row.title,
    purpose: row.purpose,
    propertyType: row.propertyType,
    status: row.status,
    localityPublic: row.localityPublic,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    salePricePaise: row.salePricePaise === null ? null : Number(row.salePricePaise),
    monthlyRentPaise: row.monthlyRentPaise === null ? null : Number(row.monthlyRentPaise),
    referralCode: row.referralCode,
    reviewerFeedback: row.reviewerFeedback,
    createdAt: row.createdAt.toISOString(),
  };
}

export class EstateService {
  constructor(private readonly repository: Repository) {}

  async submit(input: SubmitListingRequest, userId: string): Promise<Listing> {
    // A sale needs a price and a rental needs a rent; the database enforces
    // this too, but a 400 here reads better than a constraint violation.
    if (input.purpose === 'sale' && input.salePricePaise === undefined) {
      throw new BadRequestError('PRICE_REQUIRED', 'A sale listing needs a sale price');
    }
    if (input.purpose === 'rent' && input.monthlyRentPaise === undefined) {
      throw new BadRequestError('RENT_REQUIRED', 'A rental listing needs a monthly rent');
    }

    return toListing(await this.repository.create({ ...input, postedByUserId: userId }));
  }

  async listMine(userId: string): Promise<Listing[]> {
    return (await this.repository.listForUser(userId)).map(toListing);
  }

  /** Live listings nobody has checked yet. Nothing here is hidden from users. */
  async moderationQueue(): Promise<Listing[]> {
    return (await this.repository.listAwaitingReview()).map(toListing);
  }

  /**
   * Reviews a listing that is already live.
   *
   * Keeping it pays the referring agent; taking it down pays nobody. The award
   * deliberately does not fire when the listing is posted, because posting is
   * something an agent can cause at will — a payout on submission is a payout
   * for junk. Review is the cheapest checkpoint that cannot be farmed.
   *
   * A refused award never changes the listing's fate: it stays up, and the
   * reason is reported so an admin can see why nobody was paid.
   */
  async moderate(
    listingId: string,
    body: ModerateListingRequest,
    adminUserId: string,
  ): Promise<ModerationResult> {
    if (body.decision === 'reject' && !body.reviewerFeedback?.trim()) {
      throw new BadRequestError(
        'FEEDBACK_REQUIRED',
        'Taking a listing down needs a customer-safe explanation',
      );
    }

    const pending = await this.repository.findAwaitingReview(listingId);

    if (!pending) {
      throw new NotFoundError(
        'No listing awaiting review with that id',
        'LISTING_NOT_PENDING',
      );
    }

    const updated = await this.repository.setModerationResult(
      listingId,
      body.decision === 'approve' ? 'published' : 'rejected',
      adminUserId,
      body.reviewerFeedback,
    );

    if (!updated) {
      throw new NotFoundError('That listing was already reviewed', 'LISTING_NOT_PENDING');
    }

    const award =
      body.decision === 'approve'
        ? await this.repository.awardForApprovedListing(
            listingId,
            pending.referralCode,
            pending.postedByUserId,
          )
        : ({ paid: false as const, reason: undefined });

    return {
      listing: toListing(updated),
      // `reason` is omitted rather than nulled when paid: the contract makes it
      // optional, and a present-but-null reason reads like a missing answer.
      award: award.paid
        ? { paid: true, points: award.points, agentCode: award.agentCode }
        : { paid: false, points: null, agentCode: null, ...(award.reason ? { reason: award.reason } : {}) },
    };
  }
}
