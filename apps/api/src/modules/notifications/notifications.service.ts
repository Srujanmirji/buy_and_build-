import type { Executor, NewNotification, NotificationsRepository } from './notifications.repository.js';
import type { NotificationKind } from './notifications.schema.js';

type Repository = Pick<NotificationsRepository, 'insert' | 'insertMany'>;

/** Six columns a row, and Postgres allows 65,535 parameters a statement. */
const BATCH = 2000;

export interface NotificationInput {
  userId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  link?: string | null;
  dedupeKey?: string | null;
}

const TITLE_MAX = 80;
const BODY_MAX = 240;
const LINK = /^\/[A-Za-z0-9/_-]*$/;
// An Indian mobile number, with or without +91, spaced or dashed.
const PHONE = /(?:\+?91[\s-]?)?(?<!\d)[6-9]\d{4}[\s-]?\d{5}(?!\d)/g;

/** Fits text into `max` characters, ending in an ellipsis when it had to cut. */
/** Cut to `max` with an ellipsis, by whole characters so an emoji is never split. */
export function fit(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const chars = Array.from(clean);
  let cut = '';
  for (const char of chars) {
    if (cut.length + char.length > max - 1) break;
    cut += char;
  }
  return `${cut.trimEnd()}…`;
}

/**
 * Makes a notification safe to store and safe to show on a lock screen.
 *
 * It runs inside somebody else's transaction — the delivery, the approval —
 * so anything the database would refuse here would roll *that* back too. A
 * notification must never be the reason an order fails to deliver. So this
 * repairs rather than refuses: long text is cut to fit, a link that is not an
 * in-app path is dropped, an empty body says something rather than nothing.
 *
 * Phone numbers are blanked. Titles and bodies are written by this code from
 * templates, but some carry free text an admin wrote — a reviewer's note, a
 * support reply — and the contact-gating rule is that a number is never in a
 * payload unless revealed. A lock screen is a payload.
 */
export function prepare(input: NotificationInput): NewNotification {
  const scrub = (text: string) => text.replace(PHONE, '[number removed]');
  const link = input.link ?? null;

  return {
    userId: input.userId,
    kind: input.kind,
    title: fit(scrub(input.title), TITLE_MAX) || 'Buy & Build',
    body: fit(scrub(input.body), BODY_MAX) || 'Open the app for details.',
    link: link !== null && LINK.test(link) ? link : null,
    dedupeKey: input.dedupeKey ?? null,
  };
}

export class NotificationsService {
  constructor(private readonly repository: Repository) {}

  /**
   * Records one notification inside the caller's transaction.
   *
   * Returns the new id, or null when an event with this dedupe key was
   * already recorded — a duplicate webhook, say. The push is sent after the
   * caller commits, from the row; nothing here talks to the network.
   */
  record(executor: Executor, input: NotificationInput): Promise<string | null> {
    return this.repository.insert(executor, prepare(input));
  }

  /** The same for a crowd, one insert per `BATCH` rows so the statement stays under Postgres' parameter limit. */
  async recordMany(executor: Executor, inputs: NotificationInput[]): Promise<void> {
    for (let at = 0; at < inputs.length; at += BATCH) {
      await this.repository.insertMany(executor, inputs.slice(at, at + BATCH).map(prepare));
    }
  }
}
