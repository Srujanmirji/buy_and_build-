import { BadRequestError, ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import { contactRevealed } from '../notifications/lead-messages.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { LeadStatus, OwnedCodes, RevealsRepository, SubjectType } from './reveals.repository.js';

type Repository = Pick<
  RevealsRepository,
  | 'countThisMonth'
  | 'countReceived'
  | 'findExisting'
  | 'findPhone'
  | 'listForUser'
  | 'listReceived'
  | 'setReceivedStatus'
  | 'spend'
>;
type Notifications = Pick<NotificationsService, 'record'>;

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
    private readonly notifications?: Notifications,
  ) {}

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

  async history(userId: string) {
    const rows = await this.repository.listForUser(userId);

    return rows.map((row) => ({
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
    return this.repository.countReceived(ownerUserId, await this.ownedBy(ownerUserId));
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
    const saved =
      UUID.test(revealId) &&
      (await this.repository.setReceivedStatus(ownerUserId, await this.ownedBy(ownerUserId), revealId, {
        status: change.status,
        note,
      }));
    if (!saved) throw new NotFoundError('LEAD_NOT_FOUND', 'That lead is not on your listings.');
  }

  async received(ownerUserId: string) {
    const rows = await this.repository.listReceived(ownerUserId, await this.ownedBy(ownerUserId));

    return rows.map((row) => ({
      id: row.id,
      subjectType: row.subjectType,
      subjectCode: row.subjectCode,
      subjectName: row.subjectName,
      buyerName: row.buyerName,
      buyerPhone: row.buyerPhone,
      revealedAt: row.revealedAt.toISOString(),
      status: row.status,
      note: row.note,
    }));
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
