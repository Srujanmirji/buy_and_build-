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
  | 'findPending'
  | 'listForUser'
  | 'listPendingModeration'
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

  async moderationQueue(): Promise<Listing[]> {
    return (await this.repository.listPendingModeration()).map(toListing);
  }

  /**
   * Approving is also a spending decision.
   *
   * The award is attempted only on approval — never on submission, which could
   * be farmed by posting listings that are never approved. A rejected award
   * does not fail the moderation: the listing is still published, and the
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
        'Rejecting a listing needs a customer-safe explanation',
      );
    }

    const pending = await this.repository.findPending(listingId);

    if (!pending) {
      throw new NotFoundError(
        'No listing awaiting moderation with that id',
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
      throw new NotFoundError('That listing was already moderated', 'LISTING_NOT_PENDING');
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
