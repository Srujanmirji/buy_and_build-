import { hasAnyStaffRole, staffSignInAgain } from '../../identity/staff-roles.js';
import { ProfessionalsService } from '../professionals/professionals.service.js';
import {
  zSaveProfessionalProfile,
  zSavePortfolioItem,
  zBookExpertConsultation,
  zSendJobMessage,
  zSaveMeetingLink,
  zProviderEnquiry,
  zReviewProviderEnquiry,
} from '@buybuild/contracts/schemas';
import { Router, type Request } from 'express';

import { uploadBody } from '../../../platform/http/upload-body.js';
import { ipLimit } from '../../../platform/http/ip-limit.js';
import { shareOf } from '../../../platform/runtime/workers.js';
import {
  zCreateServiceRequest,
  zCreateServiceQuote,
  zAcceptServiceQuote,
  zBookServicePackage,
  zSaveServiceOffering,
  zUpdateServiceOffering,
  zAddServiceSlot,
  zServiceJobAction,
  zSendServiceMessage,
  zReviewServiceJob,
  zUpdateServiceDefinition,
  zSaveServiceDefinition,
  zServiceProviderReview,
  zServiceOfferingActive,
} from '@buybuild/contracts/schemas';
import { BadRequestError, NotFoundError } from '../../../platform/http/app-error.js';
import { sendStream } from '../../../platform/http/send-stream.js';
import { readSessionToken } from '../../identity/session-cookie.js';
import type { IdentityService } from '../../identity/identity.service.js';
import type { ServicesService } from './services.service.js';
import type { ServicesRepository } from './services.repository.js';
import type { StorageService } from '../../../platform/storage/storage.service.js';
import { isPhotoWidth } from '../../../platform/storage/photo-sizes.js';
import { stripImageMetadata } from '../../../platform/storage/strip-metadata.js';
import type { AuditRepository } from '../../admin/audit.repository.js';
import { addVerificationRoutes } from '../verification/verification.routes.js';
import { VerificationService } from '../verification/verification.service.js';

const uuid = (value: string) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))
    throw new BadRequestError('INVALID_ID', 'Invalid service record ID.');
  return value;
};
function parse<T>(
  schema: { safeParse: (v: unknown) => { success: boolean; data?: T } },
  body: unknown,
): T {
  const result = schema.safeParse(body);
  if (!result.success || result.data === undefined)
    throw new BadRequestError(
      'INVALID_SERVICE_INPUT',
      'Check the required fields, dates and amounts.',
    );
  return result.data;
}
export function createServicesRouter(
  service: ServicesService,
  identity: Pick<IdentityService, 'requireUser' | 'requireAdmin' | 'requireVerifier'> &
    Partial<Pick<IdentityService, 'requireStaffRole'>>,
  store: ServicesRepository,
  storage: StorageService,
  audit?: Pick<AuditRepository, 'record'>,
) {
  const router = Router();
  const professionals = new ProfessionalsService(store, service, storage);
  addVerificationRoutes(router, new VerificationService(store, storage, audit), identity);
  const user = (r: Request) => identity.requireUser(readSessionToken(r));
  const requireOps = (r: Request) =>
    identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(r), ['catalogue_ops'])
      : identity.requireAdmin(readSessionToken(r));
  const requireSupportOrOps = (r: Request) =>
    identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(r), ['catalogue_ops', 'support'])
      : identity.requireAdmin(readSessionToken(r));
  const requireMod = (r: Request) =>
    identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(r), ['moderator'])
      : identity.requireAdmin(readSessionToken(r));
  // Verifiers check a business's evidence; moderators publish or pause it. Both need the list.
  const requireVerifierOrMod = (r: Request) =>
    identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(r), ['verifier', 'moderator'])
      : identity.requireVerifier(readSessionToken(r));
  const isServiceSupportAdmin = (u: Awaited<ReturnType<typeof user>>) =>
    hasAnyStaffRole(u.staffRoles, ['support']);

  router.post('/admin/catalogue', async (r, s) => {
    const u = await requireOps(r);
    s.json(await service.createDefinition(u.id, parse(zSaveServiceDefinition, r.body)));
  });
  router.get('/admin/providers', async (r, s) => {
    await requireVerifierOrMod(r);
    s.json(await service.providerReviewList());
  });
  router.put('/admin/providers/:id', async (r, s) => {
    const u = await requireMod(r);
    s.json(
      await service.reviewProvider(
        u.id,
        uuid(String(r.params.id)),
        parse(zServiceProviderReview, r.body),
      ),
    );
  });
  router.get('/catalogue', async (_r, s) => {
    s.json(await service.catalogue());
  });
  router.get('/offerings', async (r, s) => {
    s.json(
      await service.offerings(
        typeof r.query.providerCode === 'string' ? r.query.providerCode : undefined,
        typeof r.query.serviceId === 'string' ? r.query.serviceId : undefined,
      ),
    );
  });
  router.get('/workspace', async (r, s) => {
    const u = await user(r);
    s.set('Cache-Control', 'no-store').json(await service.workspace(u.id));
  });
  router.get('/admin/workspace', async (r, s) => {
    const u = await requireSupportOrOps(r);
    s.set('Cache-Control', 'no-store').json(await service.workspace(u.id, true));
  });
  router.get('/admin/catalogue', async (r, s) => {
    await requireSupportOrOps(r);
    s.json(await service.catalogue(true));
  });
  router.put('/admin/catalogue/:serviceId', async (r, s) => {
    const u = await requireOps(r);
    s.json(
      await service.updateDefinition(
        u.id,
        String(r.params.serviceId),
        parse(zUpdateServiceDefinition, r.body),
      ),
    );
  });
  router.post('/requests', async (r, s) => {
    const u = await user(r);
    s.json(await service.request(u.id, parse(zCreateServiceRequest, r.body)));
  });
  router.post('/requests/:id/quotes', async (r, s) => {
    const u = await user(r);
    s.json(
      await service.quote(u.id, uuid(String(r.params.id)), parse(zCreateServiceQuote, r.body)),
    );
  });
  router.post('/quotes/:id/accept', async (r, s) => {
    const u = await user(r);
    s.json(
      await service.acceptQuote(
        u.id,
        uuid(String(r.params.id)),
        parse(zAcceptServiceQuote, r.body).idempotencyKey,
      ),
    );
  });
  router.post('/bookings', async (r, s) => {
    const u = await user(r);
    s.json(await service.book(u.id, parse(zBookServicePackage, r.body)));
  });
  router.post('/offerings', async (r, s) => {
    const u = await user(r);
    s.json(await service.offering(u.id, parse(zSaveServiceOffering, r.body)));
  });
  router.put('/offerings/:id', async (r, s) => {
    const u = await user(r);
    s.json(
      await service.updateOffering(
        u.id,
        uuid(String(r.params.id)),
        parse(zUpdateServiceOffering, r.body),
      ),
    );
  });
  router.put('/offerings/:id/active', async (r, s) => {
    const u = await user(r);
    const input = parse(zServiceOfferingActive, r.body);
    s.json(await service.setActive(u.id, uuid(String(r.params.id)), input.isActive));
  });
  router.post('/offerings/:id/slots', async (r, s) => {
    const u = await user(r);
    s.json(await service.slot(u.id, uuid(String(r.params.id)), parse(zAddServiceSlot, r.body)));
  });
  router.post('/jobs/:id/actions', async (r, s) => {
    const u = await user(r);
    s.json(
      await service
        .action(
          u.id,
          uuid(String(r.params.id)),
          parse(zServiceJobAction, r.body),
          isServiceSupportAdmin(u),
        )
        .catch((error: unknown) => {
          // Support past its staff session is a stranger to the job until it signs in again.
          throw u.isStaffSessionOver && error instanceof NotFoundError ? staffSignInAgain() : error;
        }),
    );
  });
  router.post('/requests/:id/messages', async (r, s) => {
    const u = await user(r);
    s.json(
      await service.message(u.id, uuid(String(r.params.id)), parse(zSendServiceMessage, r.body)),
    );
  });
  router.post('/jobs/:id/review', async (r, s) => {
    const u = await user(r);
    s.json(await service.review(u.id, uuid(String(r.params.id)), parse(zReviewServiceJob, r.body)));
  });
  router.put(
    '/requests/:id/attachment',
    uploadBody(user, { type: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], limit: '8mb' }),
    async (r, s) => {
      const u = await user(r),
        id = uuid(String(r.params.id));
      const request = await service.canReadRequest(u.id, id);
      if (request.customerId !== u.id || request.status !== 'open')
        throw new BadRequestError(
          'REQUEST_LOCKED',
          'Only the customer can attach files to an open request.',
        );
      if (!Buffer.isBuffer(r.body))
        throw new BadRequestError('FILE_REQUIRED', 'Send a JPEG, PNG, WebP or PDF.');
      const type = r.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
      // Every provider asked for a quote opens this file: a photo keeps only its picture.
      const bytes = type === 'application/pdf' ? r.body : stripImageMetadata(r.body, type);
      const file = await storage.save('service_requests', bytes, type);
      try {
        s.json(
          await store.transaction(async (tx) => {
            const locked = await tx.lockRequest(id);
            if (!locked || locked.status !== 'open')
              throw new BadRequestError('REQUEST_LOCKED', 'This request is no longer open.');
            if ((await tx.attachments(id)).length >= 5)
              throw new BadRequestError('ATTACHMENT_LIMIT', 'Five files per request.');
            return tx.insertAttachment({
              requestId: id,
              storageKey: file.key,
              fileName: (r.get('x-file-name') ?? 'Attachment').replace(/[/\\]/g, '').slice(0, 120),
            });
          }),
        );
      } catch (e) {
        await storage.remove(file.key);
        throw e;
      }
    },
  );
  router.get('/attachments/:id', async (r, s) => {
    const u = await user(r);
    const file = await store.attachment(uuid(String(r.params.id)));
    if (!file) throw new NotFoundError('FILE_NOT_FOUND', 'No such file.');
    await service.canReadRequest(u.id, file.requestId, isServiceSupportAdmin(u));
    const data = await storage.read(file.storageKey);
    s.set({
      'Content-Type': data.contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
      'Content-Disposition': 'attachment',
    });
    await sendStream(data.stream, s);
  });

  router.get('/experts', async (r, s) => {
    const number = (key: string) => {
      // Blank is a filter left empty, not zero.
      if (r.query[key] === undefined || r.query[key] === '') return undefined;
      const v = Number(r.query[key]);
      if (!Number.isSafeInteger(v) || v < 0 || v > 2000000000)
        throw new BadRequestError('INVALID_FILTER', 'Use non-negative integer filter values.');
      return v;
    };
    const text = (key: string) => {
      // Blank is a filter left empty, not zero.
      if (r.query[key] === undefined || r.query[key] === '') return undefined;
      const value = r.query[key];
      const list = key === 'type' || key === 'city' || key === 'specialization';
      const limit = list ? 2000 : 160;
      if (
        typeof value !== 'string' ||
        value.length > limit ||
        (list && (value.split(',').length > 50 || value.split(',').some((part) => !part.trim())))
      )
        throw new BadRequestError('INVALID_FILTER', 'Use a valid filter value.');
      return value.trim() || undefined;
    };
    s.json(
      await professionals.search({
        type: text('type'),
        specialization: text('specialization'),
        city: text('city'),
        q: text('q'),
        sort: text('sort'),
        offset: number('offset'),
        minPricePaise: number('minPricePaise'),
        maxPricePaise: number('maxPricePaise'),
      }),
    );
  });
  router.get('/professionals/:code', async (r, s) =>
    s.json(await professionals.detail(String(r.params.code))),
  );
  router.put('/professionals/:id/profile', async (r, s) => {
    const u = await user(r);
    s.json(
      await professionals.saveProfile(
        u.id,
        uuid(String(r.params.id)),
        parse(zSaveProfessionalProfile, r.body),
      ),
    );
  });
  router.post('/professionals/:id/portfolio', async (r, s) => {
    const u = await user(r);
    s.json(
      await professionals.addPortfolio(
        u.id,
        uuid(String(r.params.id)),
        parse(zSavePortfolioItem, r.body),
      ),
    );
  });
  router.put(
    '/portfolio/:id/image',
    uploadBody(user, { type: ['image/jpeg', 'image/png', 'image/webp'], limit: '8mb' }),
    async (r, s) => {
      const u = await user(r);
      if (!Buffer.isBuffer(r.body))
        throw new BadRequestError('FILE_REQUIRED', 'Send a JPEG, PNG or WebP image.');
      s.json(
        await professionals.uploadPortfolioImage(
          u.id,
          uuid(String(r.params.id)),
          r.body,
          r.get('content-type') ?? '',
        ),
      );
    },
  );
  router.get('/portfolio/:id/image/:file', async (r, s) => {
    const asked = Number(r.query.w);
    const file = await professionals.portfolioImage(
      uuid(String(r.params.id)),
      String(r.params.file),
      isPhotoWidth(asked) ? asked : undefined,
    );
    s.set({
      'Content-Type': file.contentType,
      'Content-Length': String(file.sizeBytes),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=86400',
    });
    await sendStream(file.stream, s);
  });
  router.delete('/portfolio/:id', async (r, s) => {
    const u = await user(r);
    s.json(await professionals.removePortfolio(u.id, uuid(String(r.params.id))));
  });
  router.post('/consultations', async (r, s) => {
    const u = await user(r);
    s.json(await professionals.book(u.id, parse(zBookExpertConsultation, r.body)));
  });
  router.get('/jobs/:id/session', async (r, s) => {
    const u = await user(r);
    s.set('Cache-Control', 'no-store').json(
      await professionals.session(u.id, uuid(String(r.params.id))),
    );
  });
  router.post('/jobs/:id/messages', async (r, s) => {
    const u = await user(r);
    s.json(
      await professionals.message(
        u.id,
        uuid(String(r.params.id)),
        parse(zSendJobMessage, r.body).body,
      ),
    );
  });
  router.put('/jobs/:id/meeting', async (r, s) => {
    const u = await user(r);
    s.json(
      await professionals.meeting(
        u.id,
        uuid(String(r.params.id)),
        parse(zSaveMeetingLink, r.body).meetingUrl,
      ),
    );
  });
  // Five an hour per visitor. Keyed on the visitor's address, not the proxy's,
  // or one busy hour would refuse every customer on the site.
  const enquiryLimit = ipLimit(60 * 60 * 1000, shareOf(5), 'ENQUIRY_LIMIT');
  router.post('/provider-enquiries', enquiryLimit, async (r, s) => {
    s.json(await professionals.enquiry(parse(zProviderEnquiry, r.body)));
  });
  router.get('/professionals/:id/settings', async (r, s) => {
    const u = await user(r);
    s.set('Cache-Control', 'no-store').json(
      await professionals.settings(u.id, uuid(String(r.params.id))),
    );
  });
  router.get('/admin/enquiries', async (r, s) => {
    await requireOps(r);
    s.set('Cache-Control', 'no-store').json(
      (await store.enquiries()).map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
    );
  });
  router.put('/admin/enquiries/:id', async (r, s) => {
    const u = await requireOps(r);
    s.json(
      await professionals.reviewEnquiry(
        u.id,
        uuid(String(r.params.id)),
        parse(zReviewProviderEnquiry, r.body),
      ),
    );
  });

  return router;
}
