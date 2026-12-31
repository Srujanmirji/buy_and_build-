import { isSupportTopic } from '@buybuild/contracts/support-topics';
import type { MySupportTicket } from '@buybuild/contracts/types';

import type { NotificationsService } from '../notifications/notifications.service.js';
import { supportAnswered } from '../notifications/review-messages.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import { assertCleanText } from '../../platform/content/word-filter.js';
import type { NewTicket, SupportRepository } from './support.repository.js';

type Repository = Pick<
  SupportRepository,
  'countRecentByEmail' | 'create' | 'listForReview' | 'listForUser' | 'respond'
>;

/**
 * How many an address may open in an hour.
 *
 * Generous for a person with a real problem — nobody writes in five times in
 * an hour by accident — and low enough that the open endpoint is not a way to
 * fill a table.
 */
export const MAX_TICKETS_PER_HOUR = 5;
const ONE_HOUR_MS = 60 * 60 * 1000;

/** The longest address mail can be delivered to (RFC 5321). */
const EMAIL_MAX = 254;
/** Room for two numbers and a note, as people type them. */
const PHONE_MAX = 60;
const MESSAGE_MIN = 10;
const MESSAGE_MAX = 4000;

function text(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim() : '';
}

export class SupportService {
  constructor(
    private readonly repository: Repository,
    /** Optional so existing tests construct the service unchanged. */
    private readonly notifications?: Pick<NotificationsService, 'record'>,
  ) {}

  /**
   * Records someone asking for help.
   *
   * The reference number is generated after the row is written, not before.
   * Handing out a number and then failing to store the message is exactly the
   * behaviour this replaced.
   */
  async open(body: unknown, userId: string | null, reference: string) {
    const source = (body ?? {}) as Record<string, unknown>;

    const name = text(source.name);
    if (name === '' || name.length > 120) {
      throw new BadRequestError('INVALID_NAME', 'Tell us your name.');
    }

    // Lowercased because the CHECK constraint requires it, and because two
    // tickets from the same person should count as the same person.
    const email = text(source.email).toLowerCase();
    // Length first: the pattern is only meant for text the size of an address.
    if (email.length > EMAIL_MAX || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestError('INVALID_EMAIL', 'Enter an email address we can reply to.');
    }

    const phone = text(source.phone);
    if (phone.length > PHONE_MAX) {
      throw new BadRequestError('INVALID_PHONE', 'Enter one phone number, or leave it empty.');
    }

    const message = text(source.message);
    if (message.length < MESSAGE_MIN) {
      throw new BadRequestError(
        'MESSAGE_TOO_SHORT',
        'Tell us a little more about what went wrong.',
      );
    }
    if (message.length > MESSAGE_MAX) {
      throw new BadRequestError('MESSAGE_TOO_LONG', 'Please keep it under 4000 characters.');
    }

    const category = text(source.category) || 'General Query';
    // Refused, not filed as something else: that hid what people were asking about.
    if (!isSupportTopic(category)) {
      throw new BadRequestError('UNKNOWN_TOPIC', 'Choose a topic from the list and send it again.');
    }
    const priority = source.priority === 'urgent' ? 'urgent' : 'standard';

    const recent = await this.repository.countRecentByEmail(email, new Date(Date.now() - ONE_HOUR_MS));
    if (recent >= MAX_TICKETS_PER_HOUR) {
      throw new ConflictError(
        'TOO_MANY_TICKETS',
        'You have opened several tickets in the last hour. We will reply to those first.',
      );
    }

    const ticket: NewTicket = {
      ticketCode: reference,
      userId,
      name,
      email,
      phone: phone === '' ? null : phone,
      category,
      priority,
      message,
    };

    const saved = await this.repository.create(ticket);

    return {
      ticketCode: saved.ticketCode,
      status: saved.status,
      createdAt: saved.createdAt.toISOString(),
    };
  }

  /** The signed-in customer's own. The id comes from the session, never the request. */
  async listMine(userId: string): Promise<MySupportTicket[]> {
    const rows = await this.repository.listForUser(userId);

    return rows.map((row) => ({
      ticketCode: row.ticketCode,
      category: row.category,
      message: row.message,
      status: row.status,
      answer: row.status === 'answered' && row.answerShared ? row.responseNote : null,
      answeredAt: row.respondedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async listForReview() {
    const rows = await this.repository.listForReview();

    return rows.map((row) => ({
      id: row.id,
      ticketCode: row.ticketCode,
      name: row.name,
      email: row.email,
      phone: row.phone,
      accountPhone: row.accountPhone,
      category: row.category,
      priority: row.priority,
      message: row.message,
      status: row.status,
      responseNote: row.responseNote,
      respondedAt: row.respondedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  /**
   * An admin answering or closing one.
   *
   * Marking a ticket answered without saying what was said leaves someone
   * still waiting while the queue reports them handled, so a note is required
   * to answer. Closing without one is allowed — spam and duplicates exist.
   */
  async respond(input: { id: string; status: unknown; note: unknown; adminUserId: string }) {
    const status = String(input.status);
    if (status !== 'answered' && status !== 'closed') {
      throw new BadRequestError('INVALID_STATUS', 'Answer the ticket, or close it.');
    }

    const note = text(input.note);
    if (status === 'answered' && note === '') {
      throw new BadRequestError('NOTE_REQUIRED', 'Record what you told them.');
    }
    // An answer is read by the customer in the app; a closing note stays with the team.
    if (status === 'answered') {
      if (note.length > MESSAGE_MAX) {
        throw new BadRequestError('ANSWER_TOO_LONG', 'Please keep it under 4000 characters.');
      }
      assertCleanText({ answer: note });
    }

    const notifications = this.notifications;
    const saved = await this.repository.respond(
      {
        id: input.id,
        status,
        responseNote: note === '' ? null : note,
        respondedBy: input.adminUserId,
      },
      // Only an answer is news to the customer — closing is housekeeping. And
      // only somebody with an account: a ticket from a signed-out visitor has
      // no inbox, just the email they gave.
      notifications &&
        (async (tx, responded) => {
          if (responded.status !== 'answered' || responded.userId === null) return;
          await notifications.record(
            tx,
            supportAnswered({ userId: responded.userId, ticketCode: responded.ticketCode }),
          );
        }),
    );

    if (saved === null) throw new NotFoundError('TICKET_NOT_FOUND', 'No such ticket.');
    return saved;
  }
}
