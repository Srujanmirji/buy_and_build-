import type { BlockRequest, BlockedPeople, BlockedPerson } from '@buybuild/contracts/types';

import { BadRequestError, NotFoundError } from '../../platform/http/app-error.js';
import type { BlockPlace, BlocksRepository, BlockRow } from './blocks.repository.js';

type Repository = Pick<BlocksRepository, 'block' | 'blockedBy' | 'enquiryBlocked' | 'isBlocked' | 'list' | 'unblock'>;

/**
 * The person behind what the blocker saw, and what to call the block, or null
 * when there is none. `place`, and the post itself, only for a requirement.
 */
export type BlockTarget = (
  ref: string,
  blockerUserId: string,
) => Promise<{ userId: string; label: string; place?: BlockPlace; postId?: string } | null>;

/** The live posts of these people, as public codes. Each module answers for its own. */
export type LiveCodes = (userIds: string[], limit: number) => Promise<string[]>;

/** The newest blocks looked up, and the most codes of each kind sent: far past real use. */
const MAX_HIDDEN = 1000;

/**
 * Who blocked whom, for reveals to check before giving a number out.
 *
 * Targets are named by what the blocker saw (a lead, a requirement, a listing
 * code, a builder slug) and resolved by the module that owns it, so no user id ever has to
 * reach a client.
 */
export class BlocksService {
  constructor(
    private readonly repository: Repository,
    private readonly targets: Record<BlockRequest['from'], BlockTarget>,
    private readonly live: Record<'listing' | 'provider', LiveCodes>,
  ) {}

  async block(blockerUserId: string, request: BlockRequest): Promise<BlockedPerson> {
    const target = await this.targets[request.from](request.ref.trim(), blockerUserId);
    if (target === null) throw new NotFoundError('BLOCK_TARGET_NOT_FOUND', 'There is no one to block there.');
    if (target.userId === blockerUserId) {
      throw new BadRequestError('CANNOT_BLOCK_SELF', 'You cannot block yourself.');
    }

    const label = target.label.trim().slice(0, 200) || 'Someone';
    const place = target.place ?? (request.from === 'response' ? 'response' : 'contact');
    return toBlockedPerson(await this.repository.block(blockerUserId, target.userId, label, place, target.postId));
  }

  async unblock(blockerUserId: string, blockId: string): Promise<void> {
    await this.repository.unblock(blockerUserId, blockId);
  }

  async list(blockerUserId: string): Promise<BlockedPerson[]> {
    return (await this.repository.list(blockerUserId)).map(toBlockedPerson);
  }

  /**
   * What the app leaves out of its lists: the live listings and businesses of
   * people blocked by a contact block. Never a board or response block
   * (`blockedBy`), and only codes, never whose they are.
   */
  async hiddenCodes(
    blockerUserId: string,
  ): Promise<Required<Pick<BlockedPeople, 'hiddenListingCodes' | 'hiddenProviderCodes'>>> {
    const userIds = (await this.repository.blockedBy(blockerUserId)).slice(0, MAX_HIDDEN);
    const [hiddenListingCodes, hiddenProviderCodes] = await Promise.all([
      this.live.listing(userIds, MAX_HIDDEN),
      this.live.provider(userIds, MAX_HIDDEN),
    ]);
    return { hiddenListingCodes, hiddenProviderCodes };
  }

  /**
   * Has `blockerUserId` blocked `otherUserId`, and was any such block a contact
   * one? One way: the other direction is not asked.
   */
  async isBlocked(blockerUserId: string, otherUserId: string) {
    return this.repository.isBlocked(blockerUserId, otherUserId);
  }

  async blockedBy(blockerUserId: string): Promise<string[]> {
    return this.repository.blockedBy(blockerUserId);
  }

  /**
   * The sellers a buyer's enquiry may not reach. A seller's block counts from
   * any place, as for reveals. The buyer's own counts only when it is a contact
   * block: refusing on a board or response block would tell the buyer which
   * shop wrote an anonymous post.
   */
  async enquiryBlocked(buyerUserId: string, sellerUserIds: string[]): Promise<string[]> {
    return this.repository.enquiryBlocked(buyerUserId, sellerUserIds);
  }
}

function toBlockedPerson(row: BlockRow): BlockedPerson {
  return { id: row.id, label: row.label, blockedAt: row.createdAt.toISOString() };
}
