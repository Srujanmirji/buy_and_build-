import { zListProviderRequest } from '@buybuild/contracts/schemas';
import { Router } from 'express';

import { BadRequestError } from '../../src/http/app-error.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionCookie } from '../identity/session-cookie.js';
import type { TradesService } from './trades.service.js';

type Trades = Pick<TradesService, 'findPublic' | 'list' | 'listMine' | 'search'>;
type Identity = Pick<IdentityService, 'requireUser'>;

/** Public: browsing the trade directory should not require an account. */
export function createTradesRouter(trades: Trades, identity: Identity): Router {
  const router = Router();

  router.post('/', async (request, response) => {
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));
    const parsed = zListProviderRequest.safeParse(request.body);

    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'A listing needs a business name, a trade, a locality and a city',
      );
    }

    response.status(201).json(await trades.list(parsed.data, user.id));
  });

  // Before /:listingCode, or "mine" would be read as a provider code.
  router.get('/mine', async (request, response) => {
    const user = await identity.requireUser(readSessionCookie(request.get('cookie')));

    response.status(200).json(await trades.listMine(user.id));
  });

  router.get('/search', async (request, response) => {
    const query = request.query as Record<string, string | undefined>;
    const asEnum = <T extends string>(value: string | undefined, allowed: readonly T[]) =>
      value !== undefined && (allowed as readonly string[]).includes(value)
        ? (value as T)
        : undefined;

    response.status(200).json(
      await trades.search({
        city: query.city?.trim() || undefined,
        q: query.q?.trim() || undefined,
        category: asEnum(query.category, [
          'architects',
          'plumbers',
          'electricians',
          'contractors',
        ] as const),
        sort: asEnum(query.sort, ['rating', 'experience', 'recent'] as const),
        limit: Number.isFinite(Number(query.limit)) ? Number(query.limit) : undefined,
      }),
    );
  });

  // Declared after /search so a provider code can never shadow it.
  router.get('/:listingCode', async (request, response) => {
    response.status(200).json(await trades.findPublic(request.params.listingCode));
  });

  return router;
}
