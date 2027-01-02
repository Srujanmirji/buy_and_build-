import { sql } from 'drizzle-orm';
import { check, index, pgSchema, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

import { users } from '../identity/identity.schema.js';

export const blocksSchema = pgSchema('blocks');

/**
 * One person blocking another (App Review 1.2, Google Play UGC).
 *
 * One way and owned by the blocker: the blocked person can no longer reveal
 * the blocker's number or send them an enquiry. What is hidden from the blocker
 * depends on `place`, where they blocked from: hiding more would tell them who
 * wrote an anonymous requirement. Nothing is deleted, so removing the row
 * undoes all of it. Not a moderation record: staff never see it.
 */
export const userBlocks = blocksSchema.table(
  'user_blocks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    blockerUserId: uuid('blocker_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedUserId: uuid('blocked_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /**
     * What the blocker blocked from, as they saw it: the buyer's name on a
     * lead, or the public short name of a listing's poster (its title when there
     * is none). Stored so the Blocked people list never
     * shows a name the blocker was not already shown.
     */
    label: text('label').notNull(),
    /**
     * Where it was made. `contact` (a lead, listing, business, project or
     * builder) hides their leads; `board` the requirements whose number the
     * blocker cannot get; `board_phone` the ones whose number they have or can
     * ask for; `response` their responses. The two board places are apart so
     * that blocking an anonymous post never hides one the blocker can put a
     * number to. One row per place, so a label is never shared between them.
     */
    place: text('place').notNull().default('contact'),
    /**
     * The requirement a board block was made on: it stays hidden even if its
     * author changes how they can be contacted. No foreign key, as it belongs
     * to estate; an id whose requirement is gone matches nothing.
     */
    postId: uuid('post_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Blocking twice from one place is one block; this is what makes it idempotent.
    unique('user_blocks_pair_place').on(table.blockerUserId, table.blockedUserId, table.place),
    // The key above leads with the blocker; deleting an account also finds the blocks on it.
    index('user_blocks_blocked_idx').on(table.blockedUserId),
    check(
      'user_blocks_place_check',
      sql`${table.place} in ('contact', 'board', 'board_phone', 'response')`,
    ),
    check('user_blocks_label_check', sql`char_length(${table.label}) between 1 and 200`),
    check('user_blocks_not_self', sql`${table.blockerUserId} <> ${table.blockedUserId}`),
  ],
);
