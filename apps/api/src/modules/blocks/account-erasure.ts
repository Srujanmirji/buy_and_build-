import { eq, or } from 'drizzle-orm';

import type { Executor } from '../notifications/notifications.repository.js';
import { userBlocks } from './blocks.schema.js';

/**
 * Blocks' part of deleting an account: the blocks they made, and the blocks
 * on them, whose label may carry their name. An erased account can't reveal
 * or enquire, so nothing is left for a block to stop. Safe to run twice.
 */
export async function eraseBlocksAccount(tx: Executor, userId: string): Promise<void> {
  await tx.delete(userBlocks).where(or(eq(userBlocks.blockerUserId, userId), eq(userBlocks.blockedUserId, userId)));
}
