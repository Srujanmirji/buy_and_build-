import {
  zBuyerRequirementRequest,
  zRemoveBuyerRequirementRequest,
  zRequirementReplyRequest,
  zRespondToRequirementRequest,
  zUpdateBuyerRequirementRequest,
} from '@buybuild/contracts/schemas';
import { Router } from 'express';

import { BadRequestError } from '../../../platform/http/app-error.js';
import type { IdentityService } from '../../identity/identity.service.js';
import { readSessionToken } from '../../identity/session-cookie.js';
import { uuidParam } from '../photos/listing-photos.routes.js';
import type { BrowseFilters } from './requirements.repository.js';
import type { RequirementsService } from './requirements.service.js';

type Requirements = Pick<
  RequirementsService,
  'adminRemove' | 'answers' | 'browse' | 'create' | 'deleteOwned' | 'listMine' | 'reply' | 'respond' | 'responses' | 'update'
>;
type Identity = Pick<IdentityService, 'requireAdmin' | 'requireUser'> &
  Partial<Pick<IdentityService, 'requireStaffRole'>>;

const PROPERTY_TYPES = new Set<string>(zBuyerRequirementRequest.shape.propertyTypes.element.options);

/** Mounted beside the listings router, under /v1/listings. */
export function createRequirementsRouter(requirements: Requirements, identity: Identity): Router {
  const router = Router();

  router.get('/requirements', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await requirements.browse(user, browseFilters(request.query)));
  });

  router.post('/requirements', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const parsed = zBuyerRequirementRequest.safeParse(request.body);
    if (!parsed.success) throw new BadRequestError('INVALID_REQUEST_BODY', 'Request body is not a valid requirement');
    response.status(201).json(await requirements.create(user.id, parsed.data));
  });

  router.get('/requirements/mine', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await requirements.listMine(user.id));
  });

  // Before any '/requirements/:requirementId' route, so none can take it for an id.
  router.get('/requirements/answers', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await requirements.answers(user.id));
  });

  router.patch('/requirements/:requirementId', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const id = uuidParam(request.params.requirementId);
    const parsed = zUpdateBuyerRequirementRequest.safeParse(request.body);
    if (!parsed.success) throw new BadRequestError('INVALID_REQUEST_BODY', 'Request body is not a valid requirement edit');
    response.status(200).json(await requirements.update(user.id, id, parsed.data));
  });

  router.delete('/requirements/:requirementId', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    await requirements.deleteOwned(user.id, uuidParam(request.params.requirementId));
    response.status(204).end();
  });

  router.post('/requirements/:requirementId/responses', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const id = uuidParam(request.params.requirementId);
    const parsed = zRespondToRequirementRequest.safeParse(request.body);
    if (!parsed.success) throw new BadRequestError('INVALID_REQUEST_BODY', 'Request body is not a valid response');
    response.status(201).json(await requirements.respond(user, id, parsed.data));
  });

  router.get('/requirements/:requirementId/responses', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await requirements.responses(user.id, uuidParam(request.params.requirementId)));
  });

  router.post('/requirements/:requirementId/responses/:responseId/reply', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const id = uuidParam(request.params.requirementId);
    const responseId = uuidParam(request.params.responseId);
    const parsed = zRequirementReplyRequest.safeParse(request.body ?? {});
    if (!parsed.success) throw new BadRequestError('INVALID_REQUEST_BODY', 'Request body is not a valid answer');
    await requirements.reply(user.id, id, responseId, parsed.data);
    response.status(204).end();
  });

  router.post('/requirements/:requirementId/remove', async (request, response) => {
    const admin = await (identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(request), ['moderator'])
      : identity.requireAdmin(readSessionToken(request)));
    const id = uuidParam(request.params.requirementId);
    const parsed = zRemoveBuyerRequirementRequest.safeParse(request.body);
    if (!parsed.success) throw new BadRequestError('INVALID_REQUEST_BODY', 'Say why the requirement is removed');
    await requirements.adminRemove(admin.id, id, parsed.data.reason);
    response.status(204).end();
  });

  return router;
}

/** Unknown or malformed filters are dropped rather than refused, like the listing search. */
function browseFilters(query: Record<string, unknown>): Partial<BrowseFilters> {
  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 120) : undefined);
  const whole = (value: unknown, max: number) => {
    // Through text, so blank is "not given": Number('') is 0.
    const number = Number(text(value));
    return Number.isInteger(number) && number >= 0 ? Math.min(number, max) : undefined;
  };
  const intent = text(query.intent);
  const propertyType = text(query.propertyType);
  return {
    city: text(query.city),
    intent: intent === 'buy' || intent === 'rent' ? intent : undefined,
    propertyType: propertyType && PROPERTY_TYPES.has(propertyType) ? propertyType : undefined,
    limit: Math.max(1, whole(query.limit, 50) ?? 20),
    offset: whole(query.offset, 10_000) ?? 0,
  };
}
