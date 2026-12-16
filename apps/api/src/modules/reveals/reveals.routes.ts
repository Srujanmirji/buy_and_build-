import { Router } from 'express';
import { zEnquiryRequest, zSetLeadStatusRequest } from '@buybuild/contracts/schemas';

import { BadRequestError } from '../../platform/http/app-error.js';

import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import type { RevealsService } from './reveals.service.js';

type Identity = Pick<IdentityService, 'requireUser'> &
  Partial<Pick<IdentityService, 'requireNotBlocked'>>;

/**
 * Contact reveal, which is the whole point of an account here.
 *
 * Signed in only, and enforced server-side — the button being hidden from a
 * signed-out visitor is a courtesy, not a control.
 */
export function createRevealsRouter(service: RevealsService, identity: Identity): Router {
  const router = Router();

  router.get('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json({
      ...(await service.allowance(user.id)),
      items: await service.history(user.id),
    });
  });

  /** The owner's side: who asked for their number, and theirs in return. */
  router.get('/received', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json({ items: await service.received(user.id) });
  });

  /** The owner marks where they are with one lead. */
  router.patch('/received/:revealId', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zSetLeadStatusRequest.safeParse(request.body);
    // The generated schema cannot say "at least one of", so an empty body is caught here.
    if (!parsed.success || (parsed.data.status === undefined && parsed.data.note === undefined)) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Send a status (new, called, visit_planned or closed), a note of up to 500 characters, or both',
      );
    }

    await service.setLeadStatus(user.id, request.params.revealId, parsed.data);
    response.status(204).end();
  });

  /** How many people asked on each of the owner's listings, for their dashboard. */
  router.get('/received/counts', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));

    response.status(200).json({ items: await service.receivedCounts(user.id) });
  });

  /** A written enquiry to a project's builder. Free; the builder gets the buyer's details instead. */
  router.post('/enquiries', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    identity.requireNotBlocked?.(user);
    const parsed = zEnquiryRequest.safeParse(request.body);
    if (!parsed.success) {
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Say which project, and write between 10 and 1000 characters.',
      );
    }

    response.status(201).json(await service.enquire({ ...parsed.data, userId: user.id }));
  });

  router.post('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    identity.requireNotBlocked?.(user);
    const body = (request.body ?? {}) as Record<string, unknown>;

    response.status(200).json(
      await service.reveal({
        userId: user.id,
        subjectType: String(body.subjectType ?? ''),
        subjectCode: String(body.subjectCode ?? ''),
      }),
    );
  });

  return router;
}
