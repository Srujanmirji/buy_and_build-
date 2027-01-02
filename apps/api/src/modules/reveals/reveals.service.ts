import { hasContactDetails } from '@buybuild/contracts/contact-details';

import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../platform/http/app-error.js';
import { contactRevealed, enquiryReceived } from '../notifications/lead-messages.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { startOfNextMonth } from '../../platform/time/month.js';
import type { BlocksService } from '../blocks/blocks.service.js';
import type { LeadStatus, OwnedCodes, RevealsRepository, SubjectType } from './reveals.repository.js';
import { assertCleanText } from '../../platform/content/word-filter.js';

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
type Blocks = Pick<BlocksService, 'blockedBy' | 'isBlocked'>;

/**
 * Who counts as an agent or builder for a listing's "no agents" preference:
 * referral owns professional applications, so it answers, not reveals.
 */
export interface Professionals {
  isRegisteredProfessional(userId: string): Promise<boolean>;
}

/**
 * What estate (listings) and trades (providers) answer for reveals. Their
 * services, not their tables: reveals never reads another module's schema.
 */
export interface SubjectDirectory {
  /**
   * A published subject's name and owner, or null. Never the account phone; a
   * listing may add its own second number and its agent preference.
   */
  findContactSubject(code: string): Promise<{
    code: string;
    name: string;
    ownerUserId: string;
    /** A listing's poster by their public short name; its `name` is the title. */
    posterName?: string | null;
    secondaryPhone?: string | null;
    shareWithAgents?: boolean;
  } | null>;
  listCodesPostedBy(userId: string): Promise<string[]>;
}
export type Subjects = Record<SubjectType, SubjectDirectory>;

/**
 * How many phone numbers one account may be given per calendar month: an admin
 * setting that premium owns (five until changed), and a larger one for a
 * paying member. Asked per account, because which of the two applies depends
 * on who is asking.
 */
export interface RevealAllowance {
  monthlyRevealAllowance(userId: string): Promise<number>;
  /**
   * Whether this owner's plan makes their number free to everyone who asks.
   * Absent where there is nothing to buy; then every reveal counts.
   */
  ownerGivesFree?(ownerUserId: string): Promise<boolean>;
}

const SUBJECT_TYPES = new Set<SubjectType>(['listing', 'provider', 'project']);
/** What a message calls each kind of subject. */
const SUBJECT_WORD: Record<SubjectType, string> = { listing: 'listing', provider: 'business', project: 'project' };

/** Enquiries one buyer may send in 24 hours, projects and properties together. Each one puts their number in front of someone. */
export const ENQUIRY_DAILY_CAP = 10;
export const ENQUIRY_MESSAGE_MIN = 10;
export const ENQUIRY_MESSAGE_MAX = 1000;
const RESET_DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
const DAY_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Not published and not found, and what a board or response block says too. */
const listingGone = () => new NotFoundError('SUBJECT_NOT_FOUND', 'That listing is no longer available.');
const projectGone = () => new NotFoundError('SUBJECT_NOT_FOUND', 'That project is no longer available.');

export interface RevealedContact {
  subjectType: SubjectType;
  subjectCode: string;
  name: string;
  phone: string;
  /** A listing's second number, when it has one. */
  secondaryPhone?: string;
  revealsRemaining: number;
  wasAlreadyRevealed: boolean;
}

export class RevealsService {
  constructor(
    private readonly repository: Repository,
    private readonly subjects: Subjects,
    private readonly notifications: Notifications | undefined,
    private readonly blocks: Blocks,
    private readonly professionals: Professionals,
    private readonly allowanceSetting: RevealAllowance,
  ) {}

  /**
   * Refuses outright a buyer the owner has blocked by name. Worded like any
   * unavailable contact, so the buyer is not told they were blocked.
   *
   * True for a board or response block, where the owner may be anonymous: the
   * caller must go on answering what was already disclosed, or the buyer could
   * re-open their numbers to see which one changed, and refuse only what is new,
   * exactly as if the subject were not there.
   */
  private async refuseIfBlocked(ownerUserId: string, buyerUserId: string): Promise<boolean> {
    const block = await this.blocks.isBlocked(ownerUserId, buyerUserId);
    if (block === 'contact') {
      throw new NotFoundError('CONTACT_UNAVAILABLE', "This contact isn't available right now.");
    }
    return block !== false;
  }

  /** A property owner who said no agents: a registered professional gets neither their number nor a message to them. */
  private async refuseUnwantedAgent(shareWithAgents: boolean | undefined, userId: string): Promise<void> {
    if (shareWithAgents === false && (await this.professionals.isRegisteredProfessional(userId))) {
      throw new ForbiddenError(
        'OWNER_PREFERS_NO_AGENTS',
        'The owner of this property has asked not to be contacted by agents or builders.',
      );
    }
  }

  /**
   * The owner of a published listing, business or project, and what to call a block on them:
   * a listing's poster as its page names them, else the subject's name. Never a number.
   */
  async ownerOf(subjectType: SubjectType, subjectCode: string): Promise<{ userId: string; label: string } | null> {
    const subject = await this.subjects[subjectType].findContactSubject(subjectCode);
    if (subject === null) return null;
    const poster = subject.posterName?.trim();
    return { userId: subject.ownerUserId, label: poster && !hasContactDetails(poster) ? poster : subject.name };
  }

  /** One of this owner's leads, to report or block it. Null when it is not theirs. */
  async lead(ownerUserId: string, leadId: string) {
    if (!UUID.test(leadId)) return null;
    return this.repository.findLeadBuyer(ownerUserId, await this.ownedBy(ownerUserId), leadId);
  }

  /** The buyer behind one of this owner's leads, for "Block this buyer". Null when it is not theirs. */
  async leadBuyer(ownerUserId: string, leadId: string): Promise<{ userId: string; label: string } | null> {
    const buyer = await this.lead(ownerUserId, leadId);
    return buyer === null ? null : { userId: buyer.userId, label: buyer.name ?? 'A buyer' };
  }

  /** The published subject behind a code with its poster's phone, or null. */
  private async findSubject(subjectType: SubjectType, subjectCode: string) {
    const subject = await this.subjects[subjectType].findContactSubject(subjectCode);
    if (subject === null) return null;

    const phone = await this.repository.findPhone(subject.ownerUserId);
    if (phone === null) return null;
    // Only a listing has a second number or an agent preference; never trust another directory to omit them.
    return subjectType === 'listing'
      ? { ...subject, phone }
      : { ...subject, phone, secondaryPhone: null, shareWithAgents: undefined };
  }

  async allowance(userId: string, now = new Date()) {
    const [quota, used] = await Promise.all([
      this.allowanceSetting.monthlyRevealAllowance(userId),
      this.repository.countThisMonth(userId, now),
    ]);

    // Lowered below what someone already used: none left, nothing taken back.
    return {
      monthlyQuota: quota,
      revealsRemaining: Math.max(0, quota - used),
      resetsAt: startOfNextMonth(now).toISOString(),
    };
  }

  async history(userId: string) {
    const rows = await this.repository.listForUser(userId);

    return rows.map((row) => ({
      id: row.id,
      subjectType: row.subjectType,
      subjectCode: row.subjectCode,
      subjectName: row.subjectName,
      phone: row.phone,
      // The copy stored at reveal time, as with phone.
      ...(row.secondaryPhone ? { secondaryPhone: row.secondaryPhone } : {}),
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
   * Sends a buyer's written message about a project to the builder's team, or
   * about a property to its owner.
   *
   * Free, because nothing of theirs is disclosed: the buyer's name and number
   * go to them instead, as the form says before it is sent.
   */
  async enquire(input: {
    userId: string;
    subjectType: string;
    subjectCode: string;
    message: string;
    now?: Date;
  }): Promise<{ subjectType: 'project' | 'listing'; subjectCode: string; name: string }> {
    // Providers have their own contact flow.
    const { subjectType } = input;
    if (subjectType !== 'project' && subjectType !== 'listing') {
      throw new BadRequestError('INVALID_SUBJECT', 'Enquiries can be sent about a project or a property.');
    }
    const isListing = subjectType === 'listing';
    const subjectCode = input.subjectCode.trim();
    if (subjectCode === '') {
      throw new BadRequestError('INVALID_SUBJECT', isListing ? 'Say which property.' : 'Say which project.');
    }

    const message = input.message.trim();
    if (message.length < ENQUIRY_MESSAGE_MIN || message.length > ENQUIRY_MESSAGE_MAX) {
      throw new BadRequestError(
        'INVALID_MESSAGE',
        `Write between ${ENQUIRY_MESSAGE_MIN} and ${ENQUIRY_MESSAGE_MAX} characters.`,
      );
    }

    assertCleanText({ message });

    const gone = isListing ? listingGone : projectGone;
    // A property is looked up as for a reveal, so a disabled owner's takes nothing new either.
    const subject = isListing
      ? await this.findSubject('listing', subjectCode)
      : await this.subjects.project.findContactSubject(subjectCode);
    // As with a reveal: not published and not found are one answer.
    if (subject === null) {
      throw gone();
    }
    if (subject.ownerUserId === input.userId) {
      throw new BadRequestError('OWN_SUBJECT', `This is your own ${SUBJECT_WORD[subjectType]}.`);
    }
    const refuseNew = await this.refuseIfBlocked(subject.ownerUserId, input.userId);
    // Someone blocked is answered as for a reveal: already sent, or gone.
    if (isListing && !refuseNew) await this.refuseUnwantedAgent(subject.shareWithAgents, input.userId);

    const now = input.now ?? new Date();
    const notifications = this.notifications;
    const outcome = await this.repository.sendEnquiry({
      userId: input.userId,
      subjectType,
      subjectCode,
      subjectName: subject.name,
      message,
      dailyCap: ENQUIRY_DAILY_CAP,
      since: new Date(now.getTime() - DAY_MS),
      refuseNew,
      onSent: notifications
        ? (tx) =>
            notifications.record(
              tx,
              enquiryReceived({
                ownerUserId: subject.ownerUserId,
                buyerUserId: input.userId,
                subjectType,
                subjectCode,
                subjectName: subject.name,
              }),
            )
        : undefined,
    });

    if (!outcome.ok) {
      if (outcome.reason === 'refused') throw gone();
      throw outcome.reason === 'already_sent'
        ? new ConflictError(
            'ENQUIRY_ALREADY_SENT',
            isListing
              ? 'You have already messaged the owner about this property. They have your number and can call you.'
              : 'You have already sent an enquiry about this project. The builder has your number and will call you.',
          )
        : new ConflictError(
            'ENQUIRY_DAILY_LIMIT',
            `You can send ${ENQUIRY_DAILY_CAP} enquiries a day. Try again tomorrow.`,
          );
    }

    return { subjectType, subjectCode, name: subject.name };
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
      throw listingGone();
    }

    // Your own number is not a lead, and must not spend a reveal. Checked after
    // the lookup, so it says nothing about listings that are not public.
    if (subject.ownerUserId === input.userId) {
      throw new BadRequestError('OWN_SUBJECT', `This is your own ${SUBJECT_WORD[subjectType]}.`);
    }

    // Before the "already revealed" answer too: a contact block also stops a number being handed out again.
    const refuseNew = await this.refuseIfBlocked(subject.ownerUserId, input.userId);

    const revealedBefore = async (row: { phone: string; secondaryPhone: string | null }): Promise<RevealedContact> => ({
      subjectType,
      subjectCode,
      name: subject.name,
      phone: row.phone,
      ...(row.secondaryPhone ? { secondaryPhone: row.secondaryPhone } : {}),
      ...(await this.allowance(input.userId, input.now)),
      wasAlreadyRevealed: true,
    });

    const already = await this.repository.findExisting(input.userId, subjectType, subjectCode);
    if (already !== null) return revealedBefore(already);
    if (refuseNew) throw listingGone();

    // After "already revealed", so an earlier reveal is never hidden; before spend, so a refusal costs nothing.
    if (subjectType === 'listing') await this.refuseUnwantedAgent(subject.shareWithAgents, input.userId);

    const now = input.now ?? new Date();
    // Read before the spend; the spend counts under the user-row lock, so
    // reveals pressed at once still cannot go over it.
    const quota = await this.allowanceSetting.monthlyRevealAllowance(input.userId);
    // The owner's plan comes first: their number costs the asker nothing.
    const isFree = (await this.allowanceSetting.ownerGivesFree?.(subject.ownerUserId)) ?? false;
    const notifications = this.notifications;
    const spent = await this.repository.spend({
      userId: input.userId,
      subjectType,
      subjectCode,
      subjectName: subject.name,
      phone: subject.phone,
      secondaryPhone: subject.secondaryPhone ?? null,
      monthlyQuota: quota,
      isFree,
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
        `You have used all ${quota} contact reveals this month. They come back on ${RESET_DATE.format(startOfNextMonth(now))}.`,
      );
    }

    if (spent.earlier) return revealedBefore(spent.earlier);

    return {
      subjectType,
      subjectCode,
      name: subject.name,
      phone: subject.phone,
      ...(subject.secondaryPhone ? { secondaryPhone: subject.secondaryPhone } : {}),
      revealsRemaining: Math.max(0, quota - spent.used),
      wasAlreadyRevealed: false,
    };
  }
}
