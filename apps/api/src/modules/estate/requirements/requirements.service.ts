import type { StaffRole } from '@buybuild/contracts/types';
import { hasAnyStaffRole } from '../../identity/staff-roles.js';
import { requirementTextProblem, scrubContactDetails } from '@buybuild/contracts/contact-details';
import type {
  BuyerRequirementForSeller,
  BuyerRequirementPage,
  BuyerRequirementRequest,
  MyBuyerRequirement,
  RequirementAnswer,
  RequirementReplyRequest,
  RequirementResponse,
  RequirementResponseResult,
  RespondToRequirementRequest,
  UpdateBuyerRequirementRequest,
} from '@buybuild/contracts/types';

import type { AuditRepository } from '../../admin/audit.repository.js';
import type { NotificationsService } from '../../notifications/notifications.service.js';
import { requirementAnswered, requirementResponded } from '../../notifications/requirement-messages.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, TooManyRequestsError } from '../../../platform/http/app-error.js';
import {
  SHARED_NUMBERS_PER_DAY,
  type BrowseFilters,
  type RequirementFields,
  type RequirementRow,
  type RequirementsRepository,
} from './requirements.repository.js';
import { assertCleanText } from '../../../platform/content/word-filter.js';

/** Enough for a buyer looking in a few places at once; more is usually spam. */
export const MAX_OPEN_REQUIREMENTS = 10;

type Viewer = { id: string; staffRoles: readonly StaffRole[] };

/**
 * A buyer's or tenant's requirement (onboarding spec part 1e, decided
 * 2026-12-12): who may see it, and when the buyer's number is shared.
 */
export class RequirementsService {
  constructor(
    private readonly repository: RequirementsRepository,
    /** The buyer's number, read live from identity; never stored with the requirement. */
    private readonly phoneOf: (userId: string) => Promise<string | null>,
    private readonly notifications?: Pick<NotificationsService, 'record'>,
    private readonly audit?: Pick<AuditRepository, 'record'>,
  ) {}

  async create(userId: string, input: BuyerRequirementRequest): Promise<MyBuyerRequirement> {
    assertSensible(input);
    // The contract has already required intent, types, city and contact preference.
    const row = await this.repository.create(userId, fields(input) as RequirementFields, MAX_OPEN_REQUIREMENTS);
    if (!row) {
      throw new ConflictError(
        'TOO_MANY_REQUIREMENTS',
        `You can keep ${MAX_OPEN_REQUIREMENTS} requirements open. Close one to post another.`,
      );
    }
    return toMine(row, 0);
  }

  async listMine(userId: string): Promise<MyBuyerRequirement[]> {
    return (await this.repository.listMine(userId)).map((row) => toMine(row.requirement, row.responseCount));
  }

  async update(userId: string, id: string, patch: UpdateBuyerRequirementRequest): Promise<MyBuyerRequirement> {
    const current = await this.repository.findOwned(id, userId);
    if (!current) throw new NotFoundError('REQUIREMENT_NOT_FOUND', 'No such requirement');
    if (current.status === 'removed') {
      throw new ConflictError('REQUIREMENT_REMOVED', 'Our team removed this requirement, so it cannot be changed.');
    }
    // Switching to renting drops a possession wish that only made sense for buying.
    const dropsPossession = patch.intent === 'rent' && patch.possession === undefined;
    assertSensible({ ...fromRow(current), ...(dropsPossession ? { possession: undefined } : {}), ...patch });
    const { status, ...rest } = patch;
    const updated = await this.repository.update(
      id,
      userId,
      { ...fields(rest), ...(dropsPossession ? { possession: null } : {}), status },
      MAX_OPEN_REQUIREMENTS,
    );
    if (updated === 'over_limit') {
      throw new ConflictError('TOO_MANY_REQUIREMENTS', `You can keep ${MAX_OPEN_REQUIREMENTS} requirements open.`);
    }
    // Removed between the read and the write.
    if (!updated) throw new ConflictError('REQUIREMENT_REMOVED', 'Our team removed this requirement.');
    const mine = await this.repository.listMine(userId);
    return toMine(updated, mine.find((row) => row.requirement.id === id)?.responseCount ?? 0);
  }

  async deleteOwned(userId: string, id: string): Promise<void> {
    if (!(await this.repository.deleteOwned(id, userId))) {
      throw new NotFoundError('REQUIREMENT_NOT_FOUND', 'No such requirement');
    }
  }

  async browse(viewer: Viewer, filters: Partial<BrowseFilters>): Promise<BuyerRequirementPage> {
    await this.assertCanRespond(viewer);
    const { rows, total } = await this.repository.browse(viewer.id, {
      ...filters,
      limit: filters.limit ?? 20,
      offset: filters.offset ?? 0,
    });
    // Reading claims nothing: only responding spends the daily allowance, so a buyer's edit cannot.
    const items = rows.map(({ requirement, buyerPhone, hasResponded, mayShowNumber }): BuyerRequirementForSeller => ({
      id: requirement.id,
      ...publicFields(requirement),
      hasResponded,
      buyerPhone: mayShowNumber && requirement.contactPreference === 'share_phone' ? buyerPhone : null,
      createdAt: requirement.createdAt.toISOString(),
    }));
    return { items, total };
  }

  async respond(viewer: Viewer, id: string, body: RespondToRequirementRequest): Promise<RequirementResponseResult> {
    await this.assertCanRespond(viewer);
    assertCleanText({ message: body.message });
    const requirement = await this.repository.findOpen(id, viewer.id);
    if (!requirement) throw new NotFoundError('REQUIREMENT_NOT_FOUND', 'That requirement is no longer open');
    if (requirement.userId === viewer.id) {
      throw new BadRequestError('OWN_REQUIREMENT', 'You cannot respond to your own requirement');
    }

    let listingId: string | null = null;
    if (body.listingCode) {
      listingId = await this.repository.findOwnLiveListing(body.listingCode, viewer.id);
      if (!listingId) throw new BadRequestError('LISTING_NOT_YOURS', 'Quote one of your own live listings');
    }

    const notifications = this.notifications;
    const recorded = await this.repository.respond(
      // The row's own id: the path's may be in capitals, and number claims compare ids as text.
      { requirementId: requirement.id, responderUserId: viewer.id, listingId, message: scrubContactDetails(body.message.trim()) },
      notifications &&
        ((tx) =>
          notifications.record(
            tx,
            requirementResponded({
              buyerUserId: requirement.userId,
              requirementId: requirement.id,
              responderUserId: viewer.id,
              city: requirement.city,
            }),
          )),
    );
    if (recorded.outcome === 'gone') throw new NotFoundError('REQUIREMENT_NOT_FOUND', 'That requirement is no longer open');
    if (recorded.outcome === 'already_responded') {
      throw new ConflictError('ALREADY_RESPONDED', 'You have already responded to this requirement');
    }
    if (recorded.outcome === 'over_limit') {
      throw new TooManyRequestsError(
        'SHARED_NUMBERS_DAILY_LIMIT',
        `You can get ${SHARED_NUMBERS_PER_DAY} buyers' phone numbers a day, and you have reached that. Please try again tomorrow.`,
        // The count is over a rolling 24 hours, so a day is the most there is to wait.
        24 * 60 * 60,
      );
    }

    return { buyerPhone: recorded.sharesPhone ? await this.phoneOf(requirement.userId) : null };
  }

  /**
   * The buyer behind a requirement, for a block. The label names the city only:
   * the post is anonymous, and Blocked people must not say who wrote it.
   */
  async postAuthor(viewerId: string, id: string) {
    const post = await this.repository.findPostSeen(id, viewerId, { evenIfBlocked: false });
    if (!post) return null;
    return { userId: post.userId, label: `Buyer looking in ${post.city}`, place: post.place, postId: post.id };
  }

  /** Who sent a response to this buyer, for a block, named as the buyer saw them. */
  async responder(buyerUserId: string, responseId: string): Promise<{ userId: string; label: string } | null> {
    const response = await this.repository.findReceivedResponse(responseId, buyerUserId);
    return response && { userId: response.responderUserId, label: response.responderName ?? 'A Buy N Build member' };
  }

  /** The buyer who answered this responder's response, for a block, named as the answer showed them. */
  async answerer(responderUserId: string, responseId: string): Promise<{ userId: string; label: string } | null> {
    const answer = await this.repository.findAnswer(responseId, responderUserId);
    return answer && { userId: answer.buyerUserId, label: answer.buyerName ?? 'A buyer' };
  }

  async responses(userId: string, id: string): Promise<RequirementResponse[]> {
    if (!(await this.repository.findOwned(id, userId))) {
      throw new NotFoundError('REQUIREMENT_NOT_FOUND', 'No such requirement');
    }
    return (await this.repository.listResponses(id)).map((row) => ({
      id: row.id,
      responderName: row.responderName,
      responderKind: row.isAgent ? 'agent' : 'owner',
      listingCode: row.listingCode ?? null,
      message: row.message,
      createdAt: row.createdAt.toISOString(),
      repliedAt: row.repliedAt?.toISOString() ?? null,
      replyMessage: row.replyMessage,
    }));
  }

  /** The buyer answers one response, which gives that responder their name and number. */
  async reply(userId: string, id: string, responseId: string, body: RequirementReplyRequest): Promise<void> {
    const message = body.message?.trim() || null;
    assertCleanText({ message });
    const notifications = this.notifications;
    const outcome = await this.repository.reply(
      { requirementId: id, responseId, buyerUserId: userId, message },
      notifications &&
        ((tx, to) => notifications.record(tx, requirementAnswered({ ...to, responseId }))),
    );
    if (outcome === 'gone') throw new NotFoundError('RESPONSE_NOT_FOUND', 'No such response');
    if (outcome === 'unreachable') {
      throw new NotFoundError('CONTACT_UNAVAILABLE', "This person can't be reached right now.");
    }
    if (outcome === 'already_answered') {
      throw new ConflictError('ALREADY_ANSWERED', 'You have already answered this response');
    }
  }

  /** What buyers sent back to this responder. */
  async answers(userId: string): Promise<RequirementAnswer[]> {
    return (await this.repository.listAnswers(userId)).map((row) => ({
      ...row,
      intent: row.intent as RequirementAnswer['intent'],
      propertyTypes: row.propertyTypes as RequirementAnswer['propertyTypes'],
      repliedAt: row.repliedAt!.toISOString(),
    }));
  }

  async adminRemove(adminUserId: string, id: string, reason: string): Promise<void> {
    const removed = await this.repository.remove(id, reason.trim());
    if (!removed) throw new NotFoundError('REQUIREMENT_NOT_FOUND', 'No such requirement');
    await this.audit?.record({
      action: 'requirement.removed',
      actorUserId: adminUserId,
      detail: { reason: reason.trim() },
      subjectType: 'buyer_requirement',
      subjectId: id,
    });
  }

  private async assertCanRespond(viewer: Viewer): Promise<void> {
    if (hasAnyStaffRole(viewer.staffRoles, ['moderator']) || (await this.repository.canRespond(viewer.id))) return;
    throw new ForbiddenError(
      'REQUIREMENTS_FOR_SELLERS',
      'Requirements are open to approved agents and builders, and to owners with a live listing our team has checked',
    );
  }

}

type Wishes = Partial<BuyerRequirementRequest>;

/** What the contract cannot say on its own: ranges in order, possession only when buying. */
function assertSensible(wishes: Wishes): void {
  const inOrder = (low?: number | null, high?: number | null) => low == null || high == null || low <= high;
  if (!inOrder(wishes.budgetMinPaise, wishes.budgetMaxPaise)) {
    throw new BadRequestError('BUDGET_RANGE', 'The lowest budget is above the highest');
  }
  if (!inOrder(wishes.areaMinSqft, wishes.areaMaxSqft)) {
    throw new BadRequestError('AREA_RANGE', 'The smallest area is above the largest');
  }
  if (wishes.possession != null && wishes.intent !== 'buy') {
    throw new BadRequestError('POSSESSION_FOR_BUY_ONLY', 'Ready or under construction is only asked when buying');
  }
}

/**
 * The stored columns for what the request gave. Every agent browsing
 * requirements reads the city and localities, so contact details there are
 * refused; a note loses any phone number, email or link typed into it.
 */
function fields(input: Wishes): Partial<RequirementFields> {
  assertCleanText({ city: input.city, localities: input.localities?.join(', '), note: input.note });
  const places: Array<['city' | 'localities', ReadonlyArray<string>]> = [
    ['city', input.city === undefined ? [] : [input.city]],
    // Together too, as agents read them: a number split across two places is still a number.
    ['localities', input.localities === undefined ? [] : [...input.localities, input.localities.join(', ')]],
  ];
  for (const [field, values] of places) {
    const problem = values.map((value) => requirementTextProblem(field, value)).find((found) => found !== null);
    if (problem) throw new BadRequestError(`${field.toUpperCase()}_HAS_CONTACT_DETAILS`, problem);
  }
  return {
    intent: input.intent,
    propertyTypes: input.propertyTypes,
    city: input.city?.trim(),
    localities: input.localities?.map((place) => place.trim()),
    budgetMinPaise: input.budgetMinPaise,
    budgetMaxPaise: input.budgetMaxPaise,
    areaMinSqft: input.areaMinSqft,
    areaMaxSqft: input.areaMaxSqft,
    bedrooms: input.bedrooms,
    furnishing: input.furnishing,
    possession: input.possession,
    contactPreference: input.contactPreference,
    note: input.note === undefined ? undefined : scrubContactDetails(input.note.trim()),
  };
}

function fromRow(row: RequirementRow): Wishes {
  return {
    intent: row.intent as Wishes['intent'],
    budgetMinPaise: row.budgetMinPaise ?? undefined,
    budgetMaxPaise: row.budgetMaxPaise ?? undefined,
    areaMinSqft: row.areaMinSqft ?? undefined,
    areaMaxSqft: row.areaMaxSqft ?? undefined,
    possession: (row.possession ?? undefined) as Wishes['possession'],
  };
}

function publicFields(row: RequirementRow) {
  return {
    intent: row.intent as BuyerRequirementForSeller['intent'],
    propertyTypes: row.propertyTypes as BuyerRequirementForSeller['propertyTypes'],
    city: row.city,
    localities: row.localities,
    budgetMinPaise: row.budgetMinPaise ?? undefined,
    budgetMaxPaise: row.budgetMaxPaise ?? undefined,
    areaMinSqft: row.areaMinSqft ?? undefined,
    areaMaxSqft: row.areaMaxSqft ?? undefined,
    bedrooms: row.bedrooms,
    furnishing: row.furnishing as BuyerRequirementForSeller['furnishing'],
    possession: (row.possession ?? undefined) as BuyerRequirementForSeller['possession'],
    note: row.note ?? undefined,
  };
}

function toMine(row: RequirementRow, responseCount: number): MyBuyerRequirement {
  return {
    id: row.id,
    status: row.status as MyBuyerRequirement['status'],
    ...publicFields(row),
    contactPreference: row.contactPreference as MyBuyerRequirement['contactPreference'],
    removedReason: row.removedReason,
    responseCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
