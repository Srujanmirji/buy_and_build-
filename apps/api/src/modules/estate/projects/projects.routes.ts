import {
  zBuilderInput,
  zModerateProjectRequest,
  zProjectInput,
  zSetProjectConfigurationsRequest,
  zSetVerifiedRequest,
  zVerifyProjectReraRequest,
} from '@buybuild/contracts/schemas';
import { type RequestHandler, Router } from 'express';
import type { z } from 'zod';

import { noCache } from '../../../platform/cache/response-cache.js';
import { uploadBody } from '../../../platform/http/upload-body.js';
import { BadRequestError, NotFoundError } from '../../../platform/http/app-error.js';
import { sendStream } from '../../../platform/http/send-stream.js';
import { isPhotoWidth } from '../../../platform/storage/photo-sizes.js';
import type { IdentityService } from '../../identity/identity.service.js';
import { readSessionToken } from '../../identity/session-cookie.js';
import type { ProjectsService } from './projects.service.js';

type Identity = Pick<IdentityService, 'requireAdmin' | 'requireUser'> &
  Partial<Pick<IdentityService, 'requireStaffRole'>>;
type Projects = Pick<ProjectsService, keyof ProjectsService>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONSTRUCTION = new Set(['upcoming', 'under_construction', 'ready']);

/** A malformed id is a missing thing, not a database error. */
function uuidParam(value: string | undefined): string {
  if (value === undefined || !UUID.test(value)) throw new NotFoundError('NOT_FOUND', 'Not found.');
  return value;
}

function parsed<T>(schema: z.ZodType<T>, body: unknown, message: string): T {
  const result = schema.safeParse(body);
  if (!result.success) throw new BadRequestError('INVALID_REQUEST_BODY', message);
  return result.data;
}

/**
 * A whole number from the query string, or the fallback. Blank is asked first:
 * `Number('')` is 0, which would turn an omitted limit into a page of one.
 */
function whole(value: unknown, fallback: number, max: number) {
  const text = typeof value === 'string' ? value.trim() : '';
  const number = Number(text);
  return text !== '' && Number.isInteger(number) && number >= 0 ? Math.min(number, max) : fallback;
}

/** Search filters from the query string. Unknown values are dropped: a stale shared link still shows results. */
function searchFilters(query: Record<string, unknown>) {
  const text = (key: string) => (typeof query[key] === 'string' ? (query[key] as string).trim() : '');
  const list = (key: string) => text(key).split(',').map((part) => part.trim()).filter(Boolean);

  return {
    city: text('city') || undefined,
    q: text('q').slice(0, 100) || undefined,
    construction: list('construction').filter((value) => CONSTRUCTION.has(value)) as Array<
      'upcoming' | 'under_construction' | 'ready'
    >,
    bedrooms: [...new Set(list('bedrooms').map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 4))],
    builderSlug: text('builder') || undefined,
    limit: Math.max(1, whole(query.limit, 24, 60)),
    offset: whole(query.offset, 0, 10_000),
  };
}

/** Directory filters. As above, an unknown value is dropped rather than refused. */
function builderFilters(query: Record<string, unknown>) {
  const text = (key: string) => (typeof query[key] === 'string' ? (query[key] as string).trim() : '');

  return {
    q: text('q').slice(0, 100) || undefined,
    city: text('city').slice(0, 100) || undefined,
    verifiedOnly: text('verified') === 'true',
    limit: Math.max(1, whole(query.limit, 24, 60)),
    offset: whole(query.offset, 0, 10_000),
  };
}

/**
 * Mounted at /v1/projects. Fixed paths are declared before `/:projectId` so neither is read as an id.
 *
 * `cache` is the shared Redis response cache. It is attached, by name, to the four public reads
 * below, which take no viewer and carry no phone number. Never give it to a route that reads the
 * session (the media route does, optionally): it stores a response by URL and replays it to
 * whoever asks next.
 */
export function createProjectsRouter(
  projects: Projects,
  identity: Identity,
  cache: RequestHandler = noCache,
): Router {
  const router = Router();

  // --- public ---------------------------------------------------------------

  router.get('/search', cache, async (request, response) => {
    response.status(200).json(await projects.search(searchFilters(request.query)));
  });

  router.get<{ projectCode: string }>('/public/:projectCode', cache, async (request, response) => {
    response.status(200).json(await projects.publicProject(request.params.projectCode));
  });

  router.get('/builders', cache, async (request, response) => {
    response.status(200).json(await projects.listBuilders(builderFilters(request.query)));
  });

  router.get<{ slug: string }>('/builders/:slug', cache, async (request, response) => {
    response.status(200).json(await projects.builderPage(request.params.slug));
  });

  /**
   * The image itself. A session is optional; a stale cookie is no session rather
   * than a 401, because an <img> tag cannot do anything useful with a 401.
   */
  router.get('/media/:mediaId', async (request, response) => {
    const token = readSessionToken(request);
    const viewer = token ? await identity.requireUser(token).catch(() => null) : null;
    // ?w=480 or ?w=1600 asks for a smaller copy; anything else is the original.
    const asked = Number(request.query.w);
    const width = isPhotoWidth(asked) ? asked : undefined;
    const file = await projects.mediaFile(uuidParam(request.params.mediaId), viewer, width);

    response
      .status(200)
      .set({
        'Content-Type': file.contentType,
        'Content-Length': String(file.sizeBytes),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': viewer ? 'private, max-age=300' : 'public, max-age=86400',
      });
    await sendStream(file.stream, response);
  });

  // --- staff ----------------------------------------------------------------

  const requireModerator = (token: string | undefined) =>
    identity.requireStaffRole
      ? identity.requireStaffRole(token, ['moderator'])
      : identity.requireAdmin(token);

  router.get('/admin/queue', async (request, response) => {
    await requireModerator(readSessionToken(request));
    response.status(200).json(await projects.reviewQueue());
  });

  router.patch('/admin/:projectId/moderate', async (request, response) => {
    const admin = await requireModerator(readSessionToken(request));
    const body = parsed(zModerateProjectRequest, request.body, 'decision must be approve, request_changes or reject');
    response.status(200).json(await projects.moderate(uuidParam(request.params.projectId), body, admin.id));
  });

  router.post('/admin/:projectId/rera-verified', async (request, response) => {
    const admin = await requireModerator(readSessionToken(request));
    const body = parsed(zVerifyProjectReraRequest, request.body, 'isVerified must be true or false');
    response
      .status(200)
      .json(await projects.setReraVerified(uuidParam(request.params.projectId), body, admin.id));
  });

  router.post('/admin/builders/:builderId/verified', async (request, response) => {
    const admin = await requireModerator(readSessionToken(request));
    const body = parsed(zSetVerifiedRequest, request.body, 'isVerified must be true or false');
    response
      .status(200)
      .json(await projects.setBuilderVerified(uuidParam(request.params.builderId), body.isVerified, admin.id));
  });

  // --- a builder representative's own -------------------------------------

  router.get('/my-builder', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await projects.myBuilder(user.id));
  });

  router.put('/my-builder', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const body = parsed(zBuilderInput, request.body, 'Check the builder details and try again.');
    response.status(200).json(await projects.saveMyBuilder(user.id, body));
  });

  router.get('/mine', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await projects.listMine(user.id));
  });

  router.post('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const body = parsed(zProjectInput, request.body, 'Check the project details and try again.');
    response.status(201).json(await projects.create(user.id, body));
  });

  router.get('/:projectId', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await projects.getMine(uuidParam(request.params.projectId), user.id));
  });

  router.patch('/:projectId', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const body = parsed(zProjectInput, request.body, 'Check the project details and try again.');
    response.status(200).json(await projects.update(uuidParam(request.params.projectId), user.id, body));
  });

  router.put('/:projectId/configurations', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    const body = parsed(zSetProjectConfigurationsRequest, request.body, 'Check the unit types and try again.');
    response
      .status(200)
      .json(await projects.setConfigurations(uuidParam(request.params.projectId), user.id, body.configurations));
  });

  router.post('/:projectId/submit', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await projects.submit(uuidParam(request.params.projectId), user.id));
  });

  /** One image as the raw request body, as for listing photos: no multipart dependency. */
  router.post(
    '/:projectId/media',
    uploadBody(
      (request) => identity.requireUser(readSessionToken(request)),
      { type: ['image/jpeg', 'image/png', 'image/webp'], limit: '8mb' },
    ),
    async (request, response) => {
      const user = await identity.requireUser(readSessionToken(request));
      const bytes = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
      response
        .status(201)
        .json(
          await projects.addMedia(
            uuidParam(request.params.projectId),
            user.id,
            String(request.query.kind ?? ''),
            bytes,
            String(request.headers['content-type'] ?? '').split(';')[0].trim(),
          ),
        );
    },
  );

  router.delete('/:projectId/media/:mediaId', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    await projects.removeMedia(uuidParam(request.params.projectId), uuidParam(request.params.mediaId), user.id);
    response.status(204).end();
  });

  return router;
}
