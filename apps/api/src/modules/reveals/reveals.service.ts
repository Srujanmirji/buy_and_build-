import { BadRequestError, ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import { contactRevealed, enquiryReceived } from '../notifications/lead-messages.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { BlocksService } from '../blocks/blocks.service.js';
import type { LeadStatus, OwnedCodes, RevealsRepository, SubjectType } from './reveals.repository.js';

type Repository = Pick<
  RevealsRepository,
  | 'countThisMonth'
  | 'countReceived'
  | 'findExisting'
  | 'findLeadBuyer'
  | 'findPhone'
  | 'listForUser'
  | 'listReceived'
  | 'listReceivedEnquiries'
  | 'sendEnquiry'
  | 'setEnquiryStatus'
  | 'setReceivedStatus'
  | 'spend'
>;
type Notifications = Pick<NotificationsService, 'record'>;
type Blocks = Pick<BlocksService, 'blockedBy' | 'blockersOf' | 'isBlocked'>;

/**
 * What estate (listings) and trades (providers) answer for reveals. Their
 * services, not their tables: reveals never reads another module's schema.
 */
export interface SubjectDirectory {
  /** A published subject's name and owner, or null — never its phone. */
  findContactSubject(code: string): Promise<{ code: string; name: string; ownerUserId: string } | null>;
  listCodesPostedBy(userId: string): Promise<string[]>;
}
export type Subjects = Record<SubjectType, SubjectDirectory>;

/**
 * How many phone numbers one account may be given per calendar month.
 *
 * Five is what the account page has been claiming all along. It is the free
 * allowance; when membership becomes something people can actually buy, this
 * is the number a member's allowance replaces.
 */
export const FREE_MONTHLY_REVEALS = 5;

const SUBJECT_TYPES = new Set<SubjectType>(['listing', 'provider', 'project']);

/** Enquiries one buyer may send in 24 hours. Each one puts their number in front of a builder. */
export const ENQUIRY_DAILY_CAP = 10;
export const ENQUIRY_MESSAGE_MIN = 10;
export const ENQUIRY_MESSAGE_MAX = 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RevealedContact {
  subjectType: SubjectType;
  subjectCode: string;
  name: string;
  phone: string;
  revealsRemaining: number;
  wasAlreadyRevealed: boolean;
}

export class RevealsService {
  constructor(
    private readonly repository: Repository,
    private readonly subjects: Subjects,
    private readonly notifications: Notifications | undefined,
    private readonly blocks: Blocks,
  ) {}

  /**
   * Refuses a buyer the owner has blocked. Worded like any unavailable
   * contact, so the buyer is not told they were blocked.
   */
  private async refuseIfBlocked(ownerUserId: string, buyerUserId: string): Promise<void> {
    if (await this.blocks.isBlocked(ownerUserId, buyerUserId)) {
      throw new NotFoundError('CONTACT_UNAVAILABLE', "This contact isn't available right now.");
    }
  }

  /** The owner of a published listing, business or project, and its name, for a block. */
  async ownerOf(subjectType: SubjectType, subjectCode: string): Promise<{ userId: string; label: string } | null> {
    const subject = await this.subjects[subjectType].findContactSubject(subjectCode);
    return subject === null ? null : { userId: subject.ownerUserId, label: subject.name };
  }

  /** The buyer behind one of this owner's leads, for "Block this buyer". Null when it is not theirs. */
  async leadBuyer(ownerUserId: string, leadId: string): Promise<{ userId: string; label: string } | null> {
    if (!UUID.test(leadId)) return null;
    const buyer = await this.repository.findLeadBuyer(ownerUserId, await this.ownedBy(ownerUserId), leadId);
    return buyer === null ? null : { userId: buyer.userId, label: buyer.name ?? 'A buyer' };
  }

  /** The published subject behind a code with its poster's phone, or null. */
  private async findSubject(subjectType: SubjectType, subjectCode: string) {
    const subject = await this.subjects[subjectType].findContactSubject(subjectCode);
    if (subject === null) return null;

    const phone = await this.repository.findPhone(subject.ownerUserId);
    return phone === null ? null : { ...subject, phone };
  }

  async allowance(userId: string, now = new Date()) {
    const used = await this.repository.countThisMonth(userId, now);

    return {
      monthlyQuota: FREE_MONTHLY_REVEALS,
      revealsRemaining: Math.max(0, FREE_MONTHLY_REVEALS - used),
    };
  }

  /**
   * The numbers this person was given. A number from someone who has since
   * blocked them is left out, so the block can't be read around here: the
   * reveal itself stays, and nothing is refunded.
   */
  async history(userId: string) {
    const [rows, blockers] = await Promise.all([this.repository.listForUser(userId), this.blocks.blockersOf(userId)]);
    // ponytail: one ownedBy per blocker; blocks are rare, so this is usually none.
    const withheld = await Promise.all(blockers.map((blocker) => this.ownedBy(blocker)));
    const isWithheld = (type: SubjectType, code: string) => withheld.some((owned) => owned[type].includes(code));

    return rows.filter((row) => !isWithheld(row.subjectType, row.subjectCode)).map((row) => ({
      id: row.id,
      subjectType: row.subjectType,
      subjectCode: row.subjectCode,
      subjectName: row.subjectName,
      phone: row.phone,
      revealedAt: row.revealedAt.toISOString(),
    }));
  }

  /**
   * Who asked for this person's number, on what — the buyer's details are what
   * they agreed to share when they pressed reveal.
   */
  /** How many people asked on each of the owner's listings and businesses. */
  async receivedCounts(ownerUserId: string) {
    const [owned, hidden] = await Promise.all([this.ownedBy(ownerUserId), this.blocks.blockedBy(ownerUserId)]);
    return this.repository.countReceived(ownerUserId, owned, hidden);
  }

  /** Everything this person posts now, by type: whose leads they may see. */
  private async ownedBy(ownerUserId: string): Promise<OwnedCodes> {
    const [listing, provider, project] = await Promise.all([
      this.subjects.listing.listCodesPostedBy(ownerUserId),
      this.subjects.provider.listCodesPostedBy(ownerUserId),
      this.subjects.project.listCodesPostedBy(ownerUserId),
    ]);
    // ponytail: every code an owner posts goes into one `in (...)`; fine for a
    // person's listings, a join-backed read model if an owner ever has thousands.
    return { listing, provider, project };
  }

  /**
   * The owner's status and note on one lead. A lead they cannot see
   * is a 404, the same as one that does not exist.
   */
  async setLeadStatus(
    ownerUserId: string,
    revealId: string,
    change: { status?: LeadStatus; note?: string },
  ): Promise<void> {
    // Blank is "no note", stored as null so a cleared note and a never-written one read the same.
    const note = change.note === undefined ? undefined : change.note.trim() || null;
    // A lead is a reveal or an enquiry; the id says which, so try one and then the other.
    const owned = UUID.test(revealId) ? await this.ownedBy(ownerUserId) : null;
    // A blocked buyer's lead is hidden, so it reads as not there.
    const hidden = owned === null ? [] : await this.blocks.blockedBy(ownerUserId);
    const update = { status: change.status, note };
    const saved =
      owned !== null &&
      ((await this.repository.setReceivedStatus(ownerUserId, owned, hidden, revealId, update)) ||
        (await this.repository.setEnquiryStatus(ownerUserId, owned, hidden, revealId, update)));
    if (!saved) throw new NotFoundError('LEAD_NOT_FOUND', 'That lead is not on your listings.');
  }

  /** Reveals and enquiries on what this owner posts, newest first, as one list of leads. */
  async received(ownerUserId: string) {
    // One read of the owner's blocks for the whole list, never one per lead.
    const [owned, hidden] = await Promise.all([this.ownedBy(ownerUserId), this.blocks.blockedBy(ownerUserId)]);
    const [reveals, sent] = await Promise.all([
      this.repository.listReceived(ownerUserId, owned, hidden),
      this.repository.listReceivedEnquiries(ownerUserId, owned, hidden),
    ]);

    const leads = [
      ...reveals.map((row) => ({
        id: row.id,
        kind: 'reveal' as const,
        subjectType: row.subjectType,
        subjectCode: row.subjectCode,
        subjectName: row.subjectName,
        buyerName: row.buyerName,
        buyerPhone: row.buyerPhone,
        revealedAt: row.revealedAt.toISOString(),
        message: null,
        status: row.status,
        note: row.note,
      })),
      ...sent.map((row) => ({
        id: row.id,
        kind: 'enquiry' as const,
        subjectType: row.subjectType,
        subjectCode: row.subjectCode,
        subjectName: row.subjectName,
        buyerName: row.buyerName,
        buyerPhone: row.buyerPhone,
        revealedAt: row.createdAt.toISOString(),
        message: row.message,
        status: row.status,
        note: row.note,
      })),
    ];
    // ISO timestamps in UTC sort as strings.
    return leads.sort((a, b) => b.revealedAt.localeCompare(a.revealedAt));
  }

  /**
   * Sends a buyer's written enquiry about a project to the builder's team.
   *
   * Free, because nothing of the builder's is disclosed: the buyer's name and
   * number go to the builder instead, as the form says before it is sent.
   */
  async enquire(input: {
    userId: string;
    subjectType: string;
    subjectCode: string;
    message: string;
    now?: Date;
  }): Promise<{ subjectType: 'project'; subjectCode: string; name: string }> {
    // Projects only, for now: listings and providers have their own contact flows.
    if (input.subjectType !== 'project') {
      throw new BadRequestError('INVALID_SUBJECT', 'Enquiries can be sent about a project.');
    }
    const subjectCode = input.subjectCode.trim();
    if (subjectCode === '') throw new BadRequestError('INVALID_SUBJECT', 'Say which project.');

    const message = input.message.trim();
    if (message.length < ENQUIRY_MESSAGE_MIN || message.length > ENQUIRY_MESSAGE_MAX) {
      throw new BadRequestError(
        'INVALID_MESSAGE',
        `Write between ${ENQUIRY_MESSAGE_MIN} and ${ENQUIRY_MESSAGE_MAX} characters.`,
      );
    }

    const subject = await this.subjects.project.findContactSubject(subjectCode);
    // As with a reveal: not published and not found are one answer.
    if (subject === null) {
      throw new NotFoundError('SUBJECT_NOT_FOUND', 'That project is no longer available.');
    }
    if (subject.ownerUserId === input.userId) {
      throw new BadRequestError('OWN_SUBJECT', 'This is your own project.');
    }
    await this.refuseIfBlocked(subject.ownerUserId, input.userId);

    const now = input.now ?? new Date();
    const notifications = this.notifications;
    const outcome = await this.repository.sendEnquiry({
      userId: input.userId,
      subjectType: 'project',
      subjectCode,
      subjectName: subject.name,
      message,
      dailyCap: ENQUIRY_DAILY_CAP,
      since: new Date(now.getTime() - DAY_MS),
      onSent: notifications
        ? (tx) =>
            notifications.record(
              tx,
              enquiryReceived({
                ownerUserId: subject.ownerUserId,
                buyerUserId: input.userId,
                subjectType: 'project',
                subjectCode,
                subjectName: subject.name,
              }),
            )
        : undefined,
    });

    if (!outcome.ok) {
      throw outcome.reason === 'already_sent'
        ? new ConflictError(
            'ENQUIRY_ALREADY_SENT',
            'You have already sent an enquiry about this project. The builder has your number and will call you.',
          )
        : new ConflictError(
            'ENQUIRY_DAILY_LIMIT',
            `You can send ${ENQUIRY_DAILY_CAP} enquiries a day. Try again tomorrow.`,
          );
    }

    return { subjectType: 'project', subjectCode, name: subject.name };
  }

  /**
   * Gives one contact number out, and records that it happened.
   *
   * Re-opening something already revealed costs nothing: the number was
   * already disclosed, so charging for it again would be charging twice for
   * one disclosure.
   */
  async reveal(input: {
    userId: string;
    subjectType: string;
    subjectCode: string;
    now?: Date;
  }): Promise<RevealedContact> {
    if (!SUBJECT_TYPES.has(input.subjectType as SubjectType)) {
      throw new BadRequestError('INVALID_SUBJECT', 'Ask for a listing or a provider.');
    }

    const subjectType = input.subjectType as SubjectType;
    const subjectCode = input.subjectCode.trim();
    if (subjectCode === '') {
      throw new BadRequestError('INVALID_SUBJECT', 'Say which listing or provider.');
    }

    const subject = await this.findSubject(subjectType, subjectCode);

    // Unpublished, rejected and unknown are one answer on purpose. Telling
    // them apart would let someone probe for listings that are not public.
    if (subject === null) {
      throw new NotFoundError('SUBJECT_NOT_FOUND', 'That listing is no longer available.');
    }

    // Your own number is not a lead, and must not spend a reveal. Checked after
    // the lookup, so it says nothing about listings that are not public.
    if (subject.ownerUserId === input.userId) {
      throw new BadRequestError(
        'OWN_SUBJECT',
        subjectType === 'listing' ? 'This is your own listing.' : 'This is your own business.',
      );
    }

    // Before the "already revealed" answer too: a block also stops a number being handed out again.
    await this.refuseIfBlocked(subject.ownerUserId, input.userId);

    const already = await this.repository.findExisting(input.userId, subjectType, subjectCode);
    if (already !== null) {
      return {
        subjectType,
        subjectCode,
        name: subject.name,
        phone: already.phone,
          ...(await this.allowance(input.userId, input.now)),
        wasAlreadyRevealed: true,
      };
    }

    const now = input.now ?? new Date();
    const notifications = this.notifications;
    const spent = await this.repository.spend({
      userId: input.userId,
      subjectType,
      subjectCode,
      subjectName: subject.name,
      phone: subject.phone,
      monthlyQuota: FREE_MONTHLY_REVEALS,
      now,
      // In the reveal's transaction: told if and only if it was recorded.
      onSpent: notifications
        ? (tx) =>
            notifications.record(
              tx,
              contactRevealed({
                ownerUserId: subject.ownerUserId,
                buyerUserId: input.userId,
                subjectType,
                subjectCode,
                subjectName: subject.name,
              }),
            )
        : undefined,
    });

    if (!spent.ok) {
      throw new ConflictError(
        'REVEAL_QUOTA_REACHED',
        `You have used all ${FREE_MONTHLY_REVEALS} contact reveals this month.`,
      );
    }

    return {
      subjectType,
      subjectCode,
      name: subject.name,
      phone: subject.phone,
      revealsRemaining: Math.max(0, FREE_MONTHLY_REVEALS - spent.used),
      wasAlreadyRevealed: false,
    };
  }
}
