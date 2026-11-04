import { Router } from 'express';

import { NotFoundError } from '../../../platform/http/app-error.js';
import type { IdentityService } from '../../identity/identity.service.js';
import { readSessionToken } from '../../identity/session-cookie.js';
import type { SavedSearchesService } from './saved-searches.service.js';

type Searches = Pick<SavedSearchesService, 'add' | 'list' | 'remove'>;
type Identity = Pick<IdentityService, 'requireUser'>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A buyer's saved searches. Always the caller's own: the id of the user comes from the session. */
export function createSavedSearchesRouter(searches: Searches, identity: Identity): Router {
  const router = Router();

  router.get('/saved-searches', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json((await searches.list(user.id)).map(toJson));
  });

  router.post('/saved-searches', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const body = (request.body ?? {}) as Record<string, unknown>;
    response.status(201).json(toJson(await searches.add(user.id, { label: body.label, url: body.url, query: body.query })));
  });

  router.delete('/saved-searches/:id', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    if (!UUID.test(request.params.id ?? '')) throw new NotFoundError('NOT_FOUND', 'Not found.');
    await searches.remove(user.id, request.params.id as string);
    response.status(204).end();
  });

  return router;
}

function toJson(row: { id: string; label: string; url: string; createdAt: Date }) {
  return { ...row, createdAt: row.createdAt.toISOString() };
}
