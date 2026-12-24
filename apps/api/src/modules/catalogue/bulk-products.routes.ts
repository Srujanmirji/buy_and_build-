import { Router } from 'express';

import { uploadBody } from '../../platform/http/upload-body.js';
import { sendStream } from '../../platform/http/send-stream.js';
import type { AuditRepository } from '../admin/audit.repository.js';
import type { IdentityService } from '../identity/identity.service.js';
import { readSessionToken } from '../identity/session-cookie.js';
import type { CatalogueService } from './catalogue.service.js';
import type { ProductPhotosService } from './product-photos.service.js';

type Identity = Pick<IdentityService, 'requireAdmin'> & Partial<Pick<IdentityService, 'requireStaffRole'>>;

/**
 * Filling in many products at once: the details sheet and photos named by
 * product code, and the address those photos are shown at. Mounted at /v1.
 */
export function createBulkProductsRouter(
  catalogue: Pick<CatalogueService, 'importProducts' | 'productDetails' | 'setProductDetails' | 'setProductsActive'>,
  photos: Pick<ProductPhotosService, 'add' | 'file'>,
  identity: Identity,
  audit: Pick<AuditRepository, 'record'>,
): Router {
  const router = Router();

  const requireCatalogueOps = (token: string | undefined) =>
    identity.requireStaffRole ? identity.requireStaffRole(token, ['catalogue_ops']) : identity.requireAdmin(token);

  router.get('/admin/products/details', async (request, response) => {
    await requireCatalogueOps(readSessionToken(request));
    response.status(200).json(await catalogue.productDetails());
  });

  router.post('/admin/products/details', async (request, response) => {
    const admin = await requireCatalogueOps(readSessionToken(request));
    const result = await catalogue.setProductDetails(request.body);
    await audit.record({
      actorUserId: admin.id,
      action: 'catalogue.product_details_bulk_set',
      subjectType: 'product',
      subjectId: 'sheet',
      detail: { updated: result.updated },
    });
    response.status(200).json(result);
  });

  router.post('/admin/products/import', async (request, response) => {
    const admin = await requireCatalogueOps(readSessionToken(request));
    const result = await catalogue.importProducts(request.body);
    await audit.record({
      actorUserId: admin.id,
      action: 'catalogue.products_imported',
      subjectType: 'product',
      subjectId: 'sheet',
      detail: { added: result.added, skipped: result.skipped.length, newBrands: result.newBrands },
    });
    response.status(200).json(result);
  });

  router.post('/admin/products/visibility', async (request, response) => {
    const admin = await requireCatalogueOps(readSessionToken(request));
    const body = (request.body ?? {}) as Record<string, unknown>;
    const result = await catalogue.setProductsActive(body);
    await audit.record({
      actorUserId: admin.id,
      action: 'catalogue.products_visibility_set',
      subjectType: 'product',
      subjectId: typeof body.brand === 'string' && body.brand !== '' ? body.brand : 'selection',
      detail: { isActive: body.isActive, updated: result.updated },
    });
    response.status(200).json(result);
  });

  /** One photo as the raw request body, as for ads: no multipart dependency. */
  router.post(
    '/admin/products/photos',
    uploadBody(
      (request) => requireCatalogueOps(readSessionToken(request)),
      { type: ['image/jpeg', 'image/png', 'image/webp'], limit: '8mb' },
    ),
    async (request, response) => {
      const admin = await requireCatalogueOps(readSessionToken(request));
      const bytes = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
      const contentType = String(request.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
      const result = await photos.add(request.query, bytes, contentType);
      await audit.record({
        actorUserId: admin.id,
        action: 'catalogue.product_photo_set',
        subjectType: 'product',
        subjectId: result.skuCodes[0] ?? 'none',
        detail: { products: result.skuCodes.length, url: result.url },
      });
      response.status(200).json(result);
    },
  );

  router.get('/catalogue/photos/:photoId', async (request, response) => {
    const file = await photos.file(request.params.photoId, request.query.w === '480');
    response.status(200).set({
      'Content-Type': file.contentType,
      'Content-Length': String(file.sizeBytes),
      'X-Content-Type-Options': 'nosniff',
      // A new photo is a new address, so this one never changes.
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    await sendStream(file.stream, response);
  });

  return router;
}
