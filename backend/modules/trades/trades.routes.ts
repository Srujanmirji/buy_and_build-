import { Router } from 'express';

import type { TradesService } from './trades.service.js';

type Trades = Pick<TradesService, 'findPublic' | 'search'>;

/** Public: browsing the trade directory should not require an account. */
export function createTradesRouter(trades: Trades): Router {
  const router = Router();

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
