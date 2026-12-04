import { and, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { userBlocks } from './blocks.schema.js';

export interface BlockRow {
  id: string;
  label: string;
  createdAt: Date;
}

const ROW = { id: userBlocks.id, label: userBlocks.label, createdAt: userBlocks.createdAt };

export class BlocksRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /** The block, new or the one already there: blocking twice is one block. */
  async block(blockerUserId: string, blockedUserId: string, label: string): Promise<BlockRow> {
    const [inserted] = await this.database
      .insert(userBlocks)
      .values({ blockerUserId, blockedUserId, label })
      .onConflictDoNothing()
      .returning(ROW);
    if (inserted) return inserted;

    const [existing] = await this.database
      .select(ROW)
      .from(userBlocks)
      .where(and(eq(userBlocks.blockerUserId, blockerUserId), eq(userBlocks.blockedUserId, blockedUserId)))
      .limit(1);
    // Unblocked between the insert and this read: the caller asked for a block, so make it again.
    return existing ?? this.block(blockerUserId, blockedUserId, label);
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

  async isBlocked(blockerUserId: string, blockedUserId: string): Promise<boolean> {
    const [row] = await this.database
      .select({ id: userBlocks.id })
      .from(userBlocks)
      .where(and(eq(userBlocks.blockerUserId, blockerUserId), eq(userBlocks.blockedUserId, blockedUserId)))
      .limit(1);
    return row !== undefined;
  }

  /** Everyone this person has blocked: one query, for filtering a whole list. */
  /** Everyone who has blocked this person. Served by user_blocks_blocked_idx. */
  async blockersOf(blockedUserId: string): Promise<string[]> {
    const rows = await this.database
      .select({ id: userBlocks.blockerUserId })
      .from(userBlocks)
      .where(eq(userBlocks.blockedUserId, blockedUserId));
    return rows.map((row) => row.id);
  }

  async blockedBy(blockerUserId: string): Promise<string[]> {
    const rows = await this.database
      .select({ id: userBlocks.blockedUserId })
      .from(userBlocks)
      .where(eq(userBlocks.blockerUserId, blockerUserId));
    return rows.map((row) => row.id);
  }
}
