import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { userBlocks } from './blocks.schema.js';

/** Where a block was made: it decides what is hidden from the blocker (blocks.schema.ts). */
export type BlockPlace = 'contact' | 'board' | 'board_phone' | 'response';

export interface BlockRow {
  id: string;
  label: string;
  createdAt: Date;
}

const ROW = { id: userBlocks.id, label: userBlocks.label, createdAt: userBlocks.createdAt };

export class BlocksRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /** The block, new or the one already there: blocking twice from one place is one block. */
  async block(
    blockerUserId: string,
    blockedUserId: string,
    label: string,
    place: BlockPlace,
    postId?: string,
  ): Promise<BlockRow> {
    const [inserted] = await this.database
      .insert(userBlocks)
      .values({ blockerUserId, blockedUserId, label, place, postId })
      .onConflictDoNothing()
      .returning(ROW);
    if (inserted) return inserted;

    const [existing] = await this.database
      .select(ROW)
      .from(userBlocks)
      // By place too: a board block must never answer with a named block's label.
      .where(
        and(
          eq(userBlocks.blockerUserId, blockerUserId),
          eq(userBlocks.blockedUserId, blockedUserId),
          eq(userBlocks.place, place),
        ),
      )
      .limit(1);
    // Unblocked between the insert and this read: the caller asked for a block, so make it again.
    return existing ?? this.block(blockerUserId, blockedUserId, label, place, postId);
  }

  /** Only the blocker can remove their block; anyone else's id deletes nothing. */
  async unblock(blockerUserId: string, blockId: string): Promise<void> {
    await this.database
      .delete(userBlocks)
      .where(and(eq(userBlocks.id, blockId), eq(userBlocks.blockerUserId, blockerUserId)));
  }

  async list(blockerUserId: string, limit = 200): Promise<BlockRow[]> {
    return this.database
      .select(ROW)
      .from(userBlocks)
      .where(eq(userBlocks.blockerUserId, blockerUserId))
      .orderBy(desc(userBlocks.createdAt))
      .limit(limit);
  }

  async isBlocked(blockerUserId: string, blockedUserId: string): Promise<false | 'contact' | 'elsewhere'> {
    const [row] = await this.database
      .select({ place: userBlocks.place })
      .from(userBlocks)
      .where(and(eq(userBlocks.blockerUserId, blockerUserId), eq(userBlocks.blockedUserId, blockedUserId)))
      // A contact block first: it is the stricter one, whatever else sits beside it.
      .orderBy(sql`${userBlocks.place} <> 'contact'`)
      .limit(1);
    if (!row) return false;
    return row.place === 'contact' ? 'contact' : 'elsewhere';
  }

  /**
   * Which of these sellers a buyer's enquiry may not reach, in one query: a
   * seller's block of the buyer from any place, or the buyer's own contact block.
   */
  async enquiryBlocked(buyerUserId: string, sellerUserIds: string[]): Promise<string[]> {
    if (sellerUserIds.length === 0) return [];
    const rows = await this.database
      .select({ blocker: userBlocks.blockerUserId, blocked: userBlocks.blockedUserId })
      .from(userBlocks)
      .where(
        or(
          and(eq(userBlocks.blockedUserId, buyerUserId), inArray(userBlocks.blockerUserId, sellerUserIds)),
          and(
            eq(userBlocks.blockerUserId, buyerUserId),
            inArray(userBlocks.blockedUserId, sellerUserIds),
            eq(userBlocks.place, 'contact'),
          ),
        ),
      );
    return [...new Set(rows.map((row) => (row.blocker === buyerUserId ? row.blocked : row.blocker)))];
  }

  /**
   * Everyone this person has blocked from a lead, listing, business or project,
   * newest first: one query, for filtering a whole list. Board and response
   * blocks are left out, or a lead or listing vanishing would name the writer
   * of an anonymous requirement.
   */
  async blockedBy(blockerUserId: string): Promise<string[]> {
    const rows = await this.database
      .select({ id: userBlocks.blockedUserId })
      .from(userBlocks)
      .where(and(eq(userBlocks.blockerUserId, blockerUserId), eq(userBlocks.place, 'contact')))
      .orderBy(desc(userBlocks.createdAt));
    return rows.map((row) => row.id);
  }
}
