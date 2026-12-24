import { zProviderCheckDecision } from '@buybuild/contracts/schemas';
import type { Response, Router } from 'express';

import { uploadBody } from '../../../platform/http/upload-body.js';
import { BadRequestError } from '../../../platform/http/app-error.js';
import { sendStream } from '../../../platform/http/send-stream.js';
import type { IdentityService } from '../../identity/identity.service.js';
import { readSessionToken } from '../../identity/session-cookie.js';
import type { VerificationService } from './verification.service.js';

type Identity = Pick<IdentityService, 'requireUser' | 'requireVerifier'>;

const FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

function providerId(value: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))
    throw new BadRequestError('INVALID_ID', 'Invalid service record ID.');
  return value;
}

/**
 * Headers carry Latin-1 only, so clients send the name URI-encoded: a Kannada
 * or Hindi name would otherwise fail in the browser before it left. A name
 * that doesn't decode (an older client's plain "100% clear.pdf") is kept as sent.
 * An empty result falls back in the service, which names it "document".
 */
function fileNameFrom(raw: string | undefined) {
  if (!raw) return 'document';
  let name = raw;
  try {
    name = decodeURIComponent(raw);
  } catch {
    // Kept as sent.
  }
  // Decoding can yield what a raw header can't carry: NUL (which Postgres
  // refuses), line breaks, and direction overrides that make "x\u202Efdp.exe"
  // read as a PDF to the admin.
  return name.replace(/[\p{Cc}\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, '');
}

/** Evidence files hold PAN and GST details: private, never cached, never sniffed. */
async function sendFile(response: Response, file: Awaited<ReturnType<VerificationService['file']>>) {
  response.status(200).set({
    'Content-Type': file.contentType,
    'Content-Length': String(file.sizeBytes),
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': `inline; filename="${encodeURIComponent(file.fileName)}"`,
    'Cache-Control': 'private, no-store',
  });
  await sendStream(file.stream, response);
}

/**
 * The Verified badge's evidence, on the services router itself so the
 * admin-guard test reads these routes with the rest.
 */
export function addVerificationRoutes(
  router: Router,
  checks: VerificationService,
  identity: Identity,
) {
  router.get('/admin/providers/:id/checks', async (r, s) => {
    await identity.requireVerifier(readSessionToken(r));
    s.json(await checks.forReview(providerId(String(r.params.id))));
  });
  router.put('/admin/providers/:id/checks/:kind', async (r, s) => {
    const admin = await identity.requireVerifier(readSessionToken(r));
    const decision = zProviderCheckDecision.safeParse(r.body);
    if (!decision.success)
      throw new BadRequestError(
        'INVALID_SERVICE_INPUT',
        'Approve or reject, with a note when rejecting.',
      );
    s.json(
      await checks.decide(
        admin.id,
        providerId(String(r.params.id)),
        String(r.params.kind),
        decision.data,
        admin.staffRoles,
      ),
    );
  });
  // The full PAN, for checking against the card: logged first, never cached.
  router.get('/admin/providers/:id/checks/identity/reference', async (r, s) => {
    const admin = await identity.requireVerifier(readSessionToken(r));
    const reference = await checks.revealReference(admin.id, providerId(String(r.params.id)));
    s.set('Cache-Control', 'private, no-store');
    s.json({ reference });
  });
  router.get('/admin/providers/:id/checks/:kind/file', async (r, s) => {
    const admin = await identity.requireVerifier(readSessionToken(r));
    await sendFile(s, await checks.file(admin, providerId(String(r.params.id)), String(r.params.kind)));
  });

  router.get('/providers/:id/checks', async (r, s) => {
    const user = await identity.requireUser(readSessionToken(r));
    s.json(await checks.mine(user.id, providerId(String(r.params.id))));
  });
  router.put(
    '/providers/:id/checks/:kind',
    uploadBody(
      (r) => identity.requireUser(readSessionToken(r)),
      { type: FILE_TYPES, limit: '8mb' },
    ),
    async (r, s) => {
      const user = await identity.requireUser(readSessionToken(r));
      if (!Buffer.isBuffer(r.body))
        throw new BadRequestError(
          'FILE_TYPE_NOT_ALLOWED',
          'Send a JPEG, PNG, WebP or PDF, with a matching Content-Type.',
        );
      s.json(
        await checks.upload(
          user.id,
          providerId(String(r.params.id)),
          String(r.params.kind),
          r.get('x-reference') ?? '',
          r.body,
          r.get('content-type') ?? '',
          fileNameFrom(r.get('x-file-name')),
        ),
      );
    },
  );
  router.get('/providers/:id/checks/:kind/file', async (r, s) => {
    const user = await identity.requireUser(readSessionToken(r));
    await sendFile(s, await checks.file(user, providerId(String(r.params.id)), String(r.params.kind)));
  });
}
