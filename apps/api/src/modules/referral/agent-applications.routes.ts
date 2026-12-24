import { Router } from 'express';

import type { AuditRepository } from '../admin/audit.repository.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import { uploadBody } from '../../platform/http/upload-body.js';
import { inlineDisposition } from '../../platform/http/content-disposition.js';
import { BadRequestError } from '../../platform/http/app-error.js';
import { sendStream } from '../../platform/http/send-stream.js';
import type { AgentApplicationsService } from './agent-applications.service.js';
import { logIdentityAccessFirst } from '../admin/identity-access-log.js';

type Identity = Pick<IdentityService, 'requireAdmin' | 'requireUser' | 'requireVerifier'> &
  Partial<Pick<IdentityService, 'requireStaffRole'>>;
type Audit = Pick<AuditRepository, 'record'> & Partial<Pick<AuditRepository, 'recordBefore'>>;

/**
 * Applying to be an agent, and deciding on it.
 *
 * Every applicant route takes the account from the session — never from the
 * body — so nobody can apply, or upload a PAN card, on somebody else's behalf.
 */
export function createAgentApplicationsRouter(
  service: AgentApplicationsService,
  identity: Identity,
  audit: Audit,
): Router {
  const router = Router();

  router.get('/mine', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await service.mine(user.id));
  });

  router.put('/draft', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await service.startDraft(request.body, user.id));
  });

  router.post('/', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(201).json(await service.submit(request.body, user.id));
  });

  router.put('/rera', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await service.setMyRera(request.body, user.id));
  });

  router.get('/documents', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    response.status(200).json(await service.myDocuments(user.id));
  });

  // Raw body, one file per request, the same allowlist and ceiling as the
  // seller documents — see seller.routes.ts for why not multipart.
  router.put(
    '/documents/:kind',
    uploadBody(
      (request) => identity.requireUser(readSessionToken(request)),
      { type: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], limit: '8mb' },
    ),
    async (request, response) => {
      const user = await identity.requireUser(readSessionToken(request));

      if (!Buffer.isBuffer(request.body)) {
        throw new BadRequestError(
          'FILE_TYPE_NOT_ALLOWED',
          'Send the file as JPEG, PNG, WebP or PDF, with a matching Content-Type.',
        );
      }

      const name = typeof request.query.name === 'string' ? request.query.name : 'document';
      response
        .status(200)
        .json(
          await service.saveDocument(
            user.id,
            request.params.kind,
            request.body,
            request.get('content-type') ?? '',
            name,
          ),
        );
    },
  );

  router.delete('/documents/:id', async (request, response) => {
    const user = await identity.requireUser(readSessionToken(request));
    await service.removeDocument(user.id, request.params.id);
    response.status(204).end();
  });

  // ---- admin --------------------------------------------------------------

  router.get('/admin', async (request, response) => {
    await identity.requireVerifier(readSessionToken(request));
    response.status(200).json(await service.listForReview());
  });

  router.get('/admin/approved', async (request, response) => {
    await (identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(request), ['moderator'])
      : identity.requireAdmin(readSessionToken(request)));
    response.status(200).json(await service.listApproved());
  });

  router.post('/admin/:id/designation', async (request, response) => {
    const admin = await (identity.requireStaffRole
      ? identity.requireStaffRole(readSessionToken(request), ['moderator'])
      : identity.requireAdmin(readSessionToken(request)));
    const body = (request.body ?? {}) as Record<string, unknown>;

    const { agent, reason } = await service.setDesignation({
      id: request.params.id,
      grant: body.grant,
      reason: body.reason,
      adminUserId: admin.id,
    });

    await audit.record({
      actorUserId: admin.id,
      action: `agent_application.designation_${body.grant === true ? 'granted' : 'revoked'}`,
      subjectType: 'agent_application',
      subjectId: agent.referenceNumber,
      detail: { reason },
    });

    response.status(200).json(agent);
  });

  router.post('/admin/:id/rera-verified', async (request, response) => {
    const admin = await identity.requireVerifier(readSessionToken(request));
    const body = (request.body ?? {}) as Record<string, unknown>;

    const { referenceNumber, rera } = await service.setReraVerified({
      id: request.params.id,
      isVerified: body.isVerified,
      reraNumber: body.reraNumber,
      reraState: body.reraState,
      adminUserId: admin.id,
      reviewerStaffRoles: admin.staffRoles,
    });

    await audit.record({
      actorUserId: admin.id,
      action: `agent_application.rera_${body.isVerified === true ? 'verified' : 'unverified'}`,
      subjectType: 'agent_application',
      subjectId: referenceNumber,
      detail: { reraNumber: rera.reraNumber, reraState: rera.reraState },
    });

    response.status(200).json(rera);
  });

  router.get('/admin/:id/documents', async (request, response) => {
    const admin = await identity.requireVerifier(readSessionToken(request));
    await logIdentityAccessFirst(audit, {
      action: 'kyc.documents_listed',
      actorUserId: admin.id,
      subjectType: 'agent_application',
      subjectId: request.params.id,
    });
    response.status(200).json(await service.documentsForReview(request.params.id));
  });

  /** The bytes of one Aadhaar or PAN card. Headers as for seller documents. */
  router.get('/admin/documents/:documentId/file', async (request, response) => {
    const admin = await identity.requireVerifier(readSessionToken(request));
    await logIdentityAccessFirst(audit, {
      action: 'kyc.document_viewed',
      actorUserId: admin.id,
      subjectType: 'agent_application_document',
      subjectId: request.params.documentId,
    });

    const file = await service.readDocumentForReview(request.params.documentId);

    response.setHeader('Content-Type', file.contentType);
    response.setHeader('Content-Length', String(file.sizeBytes));
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('Content-Disposition', inlineDisposition(file.originalName));

    await sendStream(file.stream, response);
  });

  router.post('/admin/:id/review', async (request, response) => {
    const admin = await identity.requireVerifier(readSessionToken(request));
    const body = (request.body ?? {}) as Record<string, unknown>;

    const reviewed = await service.review({
      id: request.params.id,
      decision: body.decision,
      feedback: body.feedback,
      adminUserId: admin.id,
      reviewerStaffRoles: admin.staffRoles,
    });

    await audit.record({
      actorUserId: admin.id,
      action: `agent_application.${reviewed.status}`,
      subjectType: 'agent_application',
      subjectId: reviewed.referenceNumber,
      detail: { feedback: reviewed.reviewerFeedback, agentCode: reviewed.agentCode },
    });

    response.status(200).json(reviewed);
  });

  return router;
}
