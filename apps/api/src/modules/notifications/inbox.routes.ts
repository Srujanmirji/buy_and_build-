import type { NotificationPage } from '@buybuild/contracts/types';
import { Router } from 'express';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import type { InboxRepository } from './inbox.repository.js';

type Identity = Pick<IdentityService, 'requireUser'>;
type Inbox = Pick<InboxRepository, 'page' | 'markRead' | 'markAllRead'>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

/** A whole number from the query, or the fallback; then kept inside [min, max]. */
function clamp(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : fallback;
  return Math.min(max, Math.max(min, parsed));
}

/** Mounted at /v1/notifications. Signed in only: an inbox belongs to an account. */
export function createInboxRouter(inbox: Inbox, identity: Identity): Router {
  const router = Router();

  router.get('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const page = clamp(request.query.page, 1, 1, Number.MAX_SAFE_INTEGER);
    const limit = clamp(request.query.limit, DEFAULT_LIMIT, 1, MAX_LIMIT);
    const result = await inbox.page(user.id, page, limit);

    const body: NotificationPage = {
      items: result.items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
        readAt: item.readAt?.toISOString() ?? null,
      })),
      page,
      limit,
      hasMore: result.hasMore,
      unreadCount: result.unreadCount,
    };
    response.status(200).json(body);
  });

  // Before /:id/read, so "read-all" is never taken for an id.
  router.post('/read-all', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    await inbox.markAllRead(user.id);

    response.status(204).end();
  });

  router.post('/:notificationId/read', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    // Idempotent, so an id that cannot be a notification is simply nothing to mark.
    if (UUID.test(request.params.notificationId)) await inbox.markRead(user.id, request.params.notificationId);

    response.status(204).end();
  });

  return router;
}
