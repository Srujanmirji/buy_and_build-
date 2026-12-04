import type { BlockRequest, BlockedPerson } from '@buybuild/contracts/types';

import { BadRequestError, NotFoundError } from '../../platform/http/app-error.js';
import type { BlocksRepository, BlockRow } from './blocks.repository.js';

type Repository = Pick<BlocksRepository, 'block' | 'blockedBy' | 'blockersOf' | 'isBlocked' | 'list' | 'unblock'>;

/** The person behind what the blocker saw, and what to call the block, or null when there is none. */
export type BlockTarget = (ref: string, blockerUserId: string) => Promise<{ userId: string; label: string } | null>;

/**
 * Who blocked whom, for reveals to check before giving a number out.
 *
 * Targets are named by what the blocker saw (a lead, a listing code, a builder
 * slug) and resolved by the module that owns it, so no user id ever has to
 * reach a client.
 */
export class BlocksService {
  constructor(
    private readonly repository: Repository,
    private readonly targets: Record<BlockRequest['from'], BlockTarget>,
  ) {}

  async block(blockerUserId: string, request: BlockRequest): Promise<BlockedPerson> {
    const target = await this.targets[request.from](request.ref.trim(), blockerUserId);
    if (target === null) throw new NotFoundError('BLOCK_TARGET_NOT_FOUND', 'There is no one to block there.');
    if (target.userId === blockerUserId) {
      throw new BadRequestError('CANNOT_BLOCK_SELF', 'You cannot block yourself.');
    }

    return toBlockedPerson(await this.repository.block(blockerUserId, target.userId, target.label.trim().slice(0, 200) || 'Someone'));
  }

  async unblock(blockerUserId: string, blockId: string): Promise<void> {
    await this.repository.unblock(blockerUserId, blockId);
  }

  async list(blockerUserId: string): Promise<BlockedPerson[]> {
    return (await this.repository.list(blockerUserId)).map(toBlockedPerson);
  }

  /** Has `blockerUserId` blocked `otherUserId`? One way: the other direction is not asked. */
  async isBlocked(blockerUserId: string, otherUserId: string): Promise<boolean> {
    return this.repository.isBlocked(blockerUserId, otherUserId);
  }

  async blockersOf(blockedUserId: string): Promise<string[]> {
    return this.repository.blockersOf(blockedUserId);
  }

  async blockedBy(blockerUserId: string): Promise<string[]> {
    return this.repository.blockedBy(blockerUserId);
  }
}

function toBlockedPerson(row: BlockRow): BlockedPerson {
  return { id: row.id, label: row.label, blockedAt: row.createdAt.toISOString() };
}
