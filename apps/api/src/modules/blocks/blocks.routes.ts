import { zBlockRequest } from '@buybuild/contracts/schemas';
import { Router } from 'express';

import { BadRequestError } from '../../platform/http/app-error.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import type { BlocksService } from './blocks.service.js';

type Identity = Pick<IdentityService, 'requireUser'>;
type Blocks = Pick<BlocksService, 'block' | 'hiddenCodes' | 'list' | 'unblock'>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Mounted at /v1/blocks. Signed in only: a block belongs to an account. */
export function createBlocksRouter(blocks: Blocks, identity: Identity): Router {
  const router = Router();

  router.get('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    const [items, hidden] = await Promise.all([blocks.list(user.id), blocks.hiddenCodes(user.id)]);

    response.status(200).json({ items, ...hidden });
  });

  router.post('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zBlockRequest.safeParse(request.body);
    if (!parsed.success || parsed.data.ref.trim() === '') {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Say what to block from (lead, listing, provider, project, builder, requirement, response or answer) and which one.',
      );
    }

    response.status(201).json(await blocks.block(user.id, parsed.data));
  });

  router.delete('/:blockId', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    // Unblocking is idempotent, so an id that cannot be a block is simply nothing to remove.
    if (UUID.test(request.params.blockId)) await blocks.unblock(user.id, request.params.blockId);

    response.status(204).end();
  });

  return router;
}
