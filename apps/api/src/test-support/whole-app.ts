import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { PGlite } from '@electric-sql/pglite';
import { pino } from 'pino';

import { accountDeletionModules, phoneChangeFollowers } from '../account-deletion-modules.js';
import { createApp } from '../app.js';
import { responseCache } from '../platform/cache/response-cache.js';
import { createObservabilityRouter } from '../platform/observability/observability.routes.js';
import { StorageService } from '../platform/storage/storage.service.js';
import { AdminRepository } from '../modules/admin/admin.repository.js';
import { createAdminRouter } from '../modules/admin/admin.routes.js';
import { RevenueSheetsRepository } from '../modules/admin/revenue-sheets.repository.js';
import { AuditRepository } from '../modules/admin/audit.repository.js';
import { AdsRepository } from '../modules/ads/ads.repository.js';
import { createAdsRouter } from '../modules/ads/ads.routes.js';
import { AdsService } from '../modules/ads/ads.service.js';
import { BlocksRepository } from '../modules/blocks/blocks.repository.js';
import { createBlocksRouter } from '../modules/blocks/blocks.routes.js';
import { BlocksService } from '../modules/blocks/blocks.service.js';
import { CatalogueRepository } from '../modules/catalogue/catalogue.repository.js';
import { createBulkProductsRouter } from '../modules/catalogue/bulk-products.routes.js';
import { CatalogueService } from '../modules/catalogue/catalogue.service.js';
import { ProductPhotosService } from '../modules/catalogue/product-photos.service.js';
import { SellerReportsRepository } from '../modules/seller/seller-reports.repository.js';
import { ProductReportsRepository } from '../modules/catalogue/product-reports.repository.js';
import { DeliveryRepository } from '../modules/delivery/delivery.repository.js';
import { createDeliveryRouter } from '../modules/delivery/delivery.routes.js';
import { DeliveryService } from '../modules/delivery/delivery.service.js';
import { ListingDocumentsRepository } from '../modules/estate/documents/listing-documents.repository.js';
import { createListingDocumentsRouter } from '../modules/estate/documents/listing-documents.routes.js';
import { ListingDocumentsService } from '../modules/estate/documents/listing-documents.service.js';
import { EstateRepository } from '../modules/estate/listings/listings.repository.js';
import { createEstateRouter } from '../modules/estate/listings/listings.routes.js';
import { EstateService } from '../modules/estate/listings/listings.service.js';
import { createListingPhotosRouter } from '../modules/estate/photos/listing-photos.routes.js';
import { ListingPhotosService } from '../modules/estate/photos/listing-photos.service.js';
import { createListingVideoRouter } from '../modules/estate/photos/listing-video.routes.js';
import { LISTING_VOICE_OVER, ListingVideoService } from '../modules/estate/photos/listing-video.service.js';
import { PlacesRepository } from '../modules/estate/places/places.repository.js';
import { createPlacesRouter } from '../modules/estate/places/places.routes.js';
import { PlacesService } from '../modules/estate/places/places.service.js';
import { ProjectsRepository } from '../modules/estate/projects/projects.repository.js';
import { createProjectsRouter } from '../modules/estate/projects/projects.routes.js';
import { ProjectsService } from '../modules/estate/projects/projects.service.js';
import { ListingReportsRepository } from '../modules/estate/reports/listing-reports.repository.js';
import { createListingReportsRouter } from '../modules/estate/reports/listing-reports.routes.js';
import { ListingReportsService } from '../modules/estate/reports/listing-reports.service.js';
import { PageReportsRepository } from '../modules/estate/reports/page-reports.repository.js';
import { createPageReportsRouter } from '../modules/estate/reports/page-reports.routes.js';
import { PageReportsService } from '../modules/estate/reports/page-reports.service.js';
import { RequirementsRepository } from '../modules/estate/requirements/requirements.repository.js';
import { createRequirementsRouter } from '../modules/estate/requirements/requirements.routes.js';
import { RequirementsService } from '../modules/estate/requirements/requirements.service.js';
import { SavedSearchesRepository } from '../modules/estate/saved-searches/saved-searches.repository.js';
import { createSavedSearchesRouter } from '../modules/estate/saved-searches/saved-searches.routes.js';
import { SavedSearchesService } from '../modules/estate/saved-searches/saved-searches.service.js';
import { GeoRepository } from '../modules/geo/geo.repository.js';
import { createGeoRouter } from '../modules/geo/geo.routes.js';
import { GeoService } from '../modules/geo/geo.service.js';
import { IdentityRepository } from '../modules/identity/identity.repository.js';
import { AccountDeletionService } from '../modules/identity/account-deletion.service.js';
import { lockActiveAccount } from '../modules/identity/account-lock.js';
import { createIdentityRouter } from '../modules/identity/identity.routes.js';
import { hashSessionToken, IdentityService } from '../modules/identity/identity.service.js';
import { PhoneChangeService } from '../modules/identity/phone-change.service.js';
import type { NotificationsService } from '../modules/notifications/notifications.service.js';
import { DevicesRepository } from '../modules/notifications/devices.repository.js';
import { createInboxRouter } from '../modules/notifications/inbox.routes.js';
import { InboxRepository } from '../modules/notifications/inbox.repository.js';
import { MaterialEnquiriesService } from '../modules/orders/material-enquiries.service.js';
import { createMaterialsRouter } from '../modules/orders/materials.routes.js';
import { OrdersRepository } from '../modules/orders/orders.repository.js';
import { OrderingRepository } from '../modules/orders/ordering.repository.js';
import { OrderingService } from '../modules/orders/ordering.service.js';
import { createOrdersRouter } from '../modules/orders/orders.routes.js';
import { OrdersService } from '../modules/orders/orders.service.js';
import { RefundsRepository } from '../modules/orders/refunds.repository.js';
import { RefundsService } from '../modules/orders/refunds.service.js';
import { ShopsService } from '../modules/orders/shops.service.js';
import { UnappliedPaymentsRepository } from '../modules/orders/unapplied-payments.repository.js';
import { UnappliedPaymentsService } from '../modules/orders/unapplied-payments.service.js';
import { PayoutsRepository } from '../modules/payouts/payouts.repository.js';
import { PayoutsService } from '../modules/payouts/payouts.service.js';
import { BillingRepository } from '../modules/billing/billing.repository.js';
import { createBillingRouter } from '../modules/billing/billing.routes.js';
import { createAppleWebhookRouter } from '../modules/billing/apple-webhook.routes.js';
import { createPlayWebhookRouter } from '../modules/billing/play-webhook.routes.js';
import { BillingService } from '../modules/billing/billing.service.js';
import { PremiumRepository } from '../modules/premium/premium.repository.js';
import { createPremiumRouter } from '../modules/premium/premium.routes.js';
import { PremiumService } from '../modules/premium/premium.service.js';
import { AgentApplicationsRepository } from '../modules/referral/agent-applications.repository.js';
import { createAgentApplicationsRouter } from '../modules/referral/agent-applications.routes.js';
import { AgentApplicationsService } from '../modules/referral/agent-applications.service.js';
import { sealAccountNumber } from '../modules/referral/payout-account.js';
import { ReferralRepository } from '../modules/referral/referral.repository.js';
import { createReferralRouter } from '../modules/referral/referral.routes.js';
import { ReferralService } from '../modules/referral/referral.service.js';
import { createSubjectReportsRouter, SubjectReportsService } from '../modules/reports/subject-reports.js';
import { SellerRepository } from '../modules/seller/seller.repository.js';
import { createSellerRouter } from '../modules/seller/seller.routes.js';
import { SellerService } from '../modules/seller/seller.service.js';
import { SupportRepository } from '../modules/support/support.repository.js';
import { createSupportRouter } from '../modules/support/support.routes.js';
import { SupportService } from '../modules/support/support.service.js';
import { ProviderReportsRepository } from '../modules/trades/provider-reports.repository.js';
import { TradesRepository } from '../modules/trades/trades.repository.js';
import { createTradesRouter } from '../modules/trades/trades.routes.js';
import { TradesService } from '../modules/trades/trades.service.js';
import { ServicesRepository } from '../modules/trades/work/services.repository.js';
import { createServicesRouter } from '../modules/trades/work/services.routes.js';
import { ServicesService } from '../modules/trades/work/services.service.js';
import { RevealsRepository } from '../modules/reveals/reveals.repository.js';
import { RequirementReportsRepository, ResponseReportsRepository } from '../modules/estate/reports/requirement-reports.repository.js';
import { leadReportsStore } from '../modules/reveals/lead-reports.js';
import { createRevealsRouter } from '../modules/reveals/reveals.routes.js';
import { RevealsService } from '../modules/reveals/reveals.service.js';

/**
 * The whole app on a seeded database, for the tests that sweep every route:
 * the serializer audit and the IDOR sweep. Test support only.
 */
/** Ten digits each, nobody else's. The stranger's own number is deliberately not here. */
export const PHONES = {
  owner: '9187364501',
  listingSecond: '9276451830',
  agent: '9365542019',
  builder: '9454633128',
  provider: '9543724237',
  seller: '9632815346',
  buyer: '9721906455',
  delivery: '9810097564',
  driver: '9908188673',
  admin: '9019279782',
  supportTicket: '9128360891',
  providerEnquiry: '9237451902',
  /** A buyer whose requirement says "contact me in the app". */
  inApp: '9346120785',
  /** A revealer who did not share their number with the owner. */
  quiet: '9457208316',
  /** On a paid order no driver has taken yet. */
  openDelivery: '9549012386',
} as const;
export type Person =
  | 'owner'
  | 'agent'
  | 'builder'
  | 'provider'
  | 'seller'
  | 'buyer'
  | 'driver'
  | 'admin'
  | 'stranger'
  | 'inApp'
  | 'quiet'
  /** Same role as a subject, no claim on their records: a role gate alone cannot refuse them. */
  | 'driver2'
  | 'seller2'
  | 'provider2'
  | 'builder2';

/** Private, non-phone fields: cheap to check in the same sweep. */
export const PRIVATE = ['PRIVATE-ADDRESS-7Q', 'PRIVATE-UNIT-7Q', 'ZZZPA7777Q', '550077007700'];

/** A throwaway key, so the payout-account route can open what the seed sealed. */
export const PAYOUT_KEY = Buffer.alloc(32, 7);

/**
 * Switches that otherwise answer before anything is looked up, which would make
 * a sweep's refusals mean nothing.
 */
export const SWEEP_ENV = { MATERIALS_ORDERING: 'true', CASHFREE_CLIENT_ID: 'test-only', CASHFREE_CLIENT_SECRET: 'test-only' };

export type Row = Record<string, unknown>;

export async function seed(pg: PGlite, storageDir: string) {
  const insert = async (table: string, row: Row): Promise<string> => {
    const columns = Object.keys(row);
    const result = await pg.query<{ id: string }>(
      `insert into ${table} (${columns.join(', ')})
       values (${columns.map((_, i) => `$${i + 1}`).join(', ')}) returning *`,
      Object.values(row),
    );
    return result.rows[0]!.id;
  };
  const file = async (folder: string, extension: string) => {
    const key = `${folder}/${crypto.randomUUID()}.${extension}`;
    await mkdir(join(storageDir, folder), { recursive: true });
    await writeFile(join(storageDir, key), 'file-bytes');
    return key;
  };

  const person = async (who: Person, digits: string) => {
    const id = await insert('identity.users', {
      phone: `+91${digits}`,
      full_name: `Person ${who}`,
      ...(who === 'admin' || who === 'driver' ? { role: who } : {}),
      ...(who === 'driver2' ? { role: 'driver' } : {}),
    });
    await insert('identity.sessions', {
      user_id: id,
      token_hash: hashSessionToken(`token-${who}`),
      expires_at: '2099-01-01',
    });
    return id;
  };
  const owner = await person('owner', PHONES.owner);
  const agent = await person('agent', PHONES.agent);
  const builder = await person('builder', PHONES.builder);
  const provider = await person('provider', PHONES.provider);
  const seller = await person('seller', PHONES.seller);
  const buyer = await person('buyer', PHONES.buyer);
  const driver = await person('driver', PHONES.driver);
  const admin = await person('admin', PHONES.admin);
  const stranger = await person('stranger', '9346542013');
  const inApp = await person('inApp', PHONES.inApp);
  const quiet = await person('quiet', PHONES.quiet);
  // Rivals call, they are not subjects, so their numbers are not in PHONES.
  await person('driver2', '9346542014');
  const seller2 = await person('seller2', '9346542015');
  const provider2 = await person('provider2', '9346542016');
  const builder2 = await person('builder2', '9346542017');

  await pg.query(`insert into geo.pincodes (pincode, district, state, latitude, longitude, localities)
    values ('580021', 'Dharwad', 'Karnataka', 15.36, 75.12, '{Vidyanagar}') on conflict do nothing`);

  const listing = async (code: string, status: string) =>
    insert('estate.listings', {
      listing_code: code,
      posted_by_user_id: owner,
      purpose: 'rent',
      status,
      title: `2 BHK ${code}`,
      locality_public: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      pincode: '580021',
      property_type: 'apartment',
      bedrooms: 2,
      relationship: 'owner',
      monthly_rent_paise: 1500000,
      published_at: new Date().toISOString(),
      secondary_phone: `+91${PHONES.listingSecond}`,
      exact_address_private: PRIVATE[0],
      unit_no_private: PRIVATE[1],
    });
  const listingId = await listing('PROP-2026-000901', 'published');
  await listing('PROP-2026-000902', 'published');
  await listing('PROP-2026-000903', 'pending_review');
  await listing('PROP-2026-000904', 'published');
  // Checked by a moderator, which is what opens the requirements board to the owner.
  await pg.query(`update estate.listings set reviewed_at = now() where listing_code = 'PROP-2026-000904'`);
  await listing('PROP-2026-000906', 'paused');
  const media = async (kind: string, extension: string, contentType: string) =>
    insert('estate.listing_media', {
      listing_id: listingId,
      kind,
      url: '/x',
      storage_key: await file('listings', extension),
      content_type: contentType,
      size_bytes: 10,
    });
  const photoId = await media('photo', 'jpg', 'image/jpeg');
  const videoId = await media('video', 'mp4', 'video/mp4');
  const voiceId = await media('voice_over', 'mp3', 'audio/mpeg');
  const documentId = await insert('estate.listing_documents', {
    listing_id: listingId,
    kind: 'ownership_proof',
    storage_key: await file('uploads', 'pdf'),
    file_name: 'deed.pdf',
  });
  await insert('estate.listing_reports', {
    listing_id: listingId,
    reporter_user_id: buyer,
    reason: 'wrong_info',
  });
  await insert('estate.shortlisted_listings', { user_id: stranger, listing_id: listingId });
  await insert('estate.saved_searches', {
    user_id: owner,
    label: 'SAVED-SEARCH-7Q',
    url: '/properties/search?city=Hubballi',
    api_query: '{}',
  });
  const requirementId = await insert('estate.buyer_requirements', {
    user_id: buyer,
    intent: 'rent',
    property_types: ['apartment'],
    city: 'Hubballi',
    contact_preference: 'share_phone',
    note: 'SHAREPHONE-7Q',
  });
  const inAppRequirementId = await insert('estate.buyer_requirements', {
    user_id: inApp,
    intent: 'rent',
    property_types: ['apartment'],
    city: 'Hubballi',
    contact_preference: 'in_app',
    note: 'INAPP-REQUIREMENT-7Q',
  });
  // Answered too: only an answered requirement would show a number at all.
  await insert('estate.requirement_responses', {
    requirement_id: inAppRequirementId,
    responder_user_id: owner,
    message: 'I have a matching flat for you',
    created_at: '2026-12-01T00:00:00Z',
    // Answered by that buyer, so the owner reads their number back.
    replied_at: '2026-12-02T00:00:00Z',
    reply_message: 'ANSWER-7Q please call me',
  });
  await insert('estate.requirement_responses', {
    requirement_id: requirementId,
    responder_user_id: owner,
    message: 'RESPONSE-7Q I have a matching flat',
    created_at: '2026-12-01T00:00:00Z',
  });
  await insert('estate.requirement_reports', {
    requirement_id: requirementId,
    reporter_user_id: stranger,
    reason: 'abusive',
    content: 'SHAREPHONE-7Q',
  });
  await insert('estate.requirement_reports', {
    response_id: await firstValue(
      pg,
      `select id from estate.requirement_responses where requirement_id = $1`,
      [requirementId],
    ),
    reporter_user_id: stranger,
    reason: 'abusive',
    content: 'RESPONSE-7Q',
  });

  const builderId = await insert('estate.builders', {
    slug: 'audit-builders',
    name: 'Audit Builders',
    managed_by_user_id: builder,
    is_verified: true,
  });
  const project = (code: string, status: string) =>
    insert('estate.projects', {
      project_code: code,
      builder_id: builderId,
      posted_by_user_id: builder,
      status,
      construction_status: 'under_construction',
      rera_number: 'PRM/KA/RERA/1',
      rera_state: 'Karnataka',
      rera_verified_at: new Date().toISOString(),
      name: `Towers ${code}`,
      locality_public: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      published_at: new Date().toISOString(),
    });
  const projectId = await project('PRJ-2026-000901', 'published');
  await project('PRJ-2026-000902', 'pending_review');
  const projectMediaId = await insert('estate.project_media', {
    project_id: projectId,
    kind: 'photo',
    url: '/x',
    storage_key: await file('projects', 'jpg'),
    content_type: 'image/jpeg',
    size_bytes: 10,
  });
  await insert('estate.page_reports', {
    project_id: projectId,
    reporter_user_id: buyer,
    reason: (await enumOfCheck(pg, 'estate.page_reports', 'reason'))!,
  });

  const providerId = await insert('trades.providers', {
    listing_code: 'SRV-2026-000901',
    posted_by_user_id: provider,
    status: 'published',
    business_name: 'Audit Plumbing',
    category: 'plumbers',
    locality: 'Vidyanagar',
    city: 'Hubballi',
    pincode: '580021',
    published_at: new Date().toISOString(),
  });
  await insert('trades.professional_profiles', {
    provider_id: providerId,
    is_expert: true,
    headline: 'EXPERT-7Q',
    expert_types: '[]',
    specializations: '[]',
    languages: '[]',
    consultation_modes: '[]',
    is_active: true,
  });
  const portfolioKey = await file('professional_portfolio', 'jpg');
  const portfolioId = await insert('trades.professional_portfolio', {
    provider_id: providerId,
    title: 'PORTFOLIO-7Q',
    description: 'A job',
    image_url: portfolioKey,
    category: 'plumbers',
    year: 2025,
    city: 'Hubballi',
  });
  const portfolioFile = portfolioKey.split('/')[1]!;
  await pg.query('update trades.professional_portfolio set image_url = $2 where id = $1', [
    portfolioId,
    `/v1/services/portfolio/${portfolioId}/image/${portfolioFile}`,
  ]);
  const offeringId = await insert('trades.service_offerings', {
    provider_id: providerId,
    service_id: 'plumbers',
    title: 'OFFERING-7Q',
    price_paise: 15000,
    unit: 'visit',
    inclusions: 'Inspection',
    pincodes: ['580021'],
  });
  await insert('trades.provider_interests', {
    provider_id: providerId,
    user_id: buyer,
    service: 'INTEREST-7Q',
  });
  await insert('trades.provider_reports', {
    provider_id: providerId,
    reporter_user_id: buyer,
    reason: (await enumOfCheck(pg, 'trades.provider_reports', 'reason'))!,
  });
  const checkKind = (await enumOfCheck(pg, 'trades.provider_verification_checks', 'kind'))!;
  await insert('trades.provider_verification_checks', {
    provider_id: providerId,
    kind: checkKind,
    storage_key: await file('kyc', 'pdf'),
    file_name: 'CHECK-7Q.pdf',
    reference: 'REF-7Q',
  });
  await insert('trades.provider_enquiries', {
    name: 'ENQUIRY-7Q',
    phone: PHONES.providerEnquiry,
    email: 'enquiry@example.test',
  });
  await insert('trades.providers', {
    listing_code: 'SRV-2026-000902',
    posted_by_user_id: provider2,
    status: 'published',
    business_name: 'Rival Plumbing',
    category: 'plumbers',
    locality: 'Vidyanagar',
    city: 'Hubballi',
    pincode: '580021',
    published_at: new Date().toISOString(),
  });
  const requestId = await insert('trades.service_requests', {
    customer_id: buyer,
    service_id: 'plumbers',
    brief: 'REQUEST-7Q',
    pincode: '580021',
    address: PRIVATE[0],
  });
  await insert('trades.request_recipients', { request_id: requestId, provider_id: providerId });
  const attachmentId = await insert('trades.service_attachments', {
    request_id: requestId,
    storage_key: await file('service_requests', 'pdf'),
    file_name: 'plan.pdf',
  });
  const jobId = await insert('trades.service_jobs', {
    customer_id: buyer,
    provider_id: providerId,
    service_id: 'plumbers',
    request_id: requestId,
    price_paise: 15000,
    scope: 'JOB-7Q',
    address: PRIVATE[0],
    pincode: '580021',
    niche: 'plumbing',
    arrival_code: '4321',
    idempotency_key: crypto.randomUUID(),
  });

  const agentApplicationId = await insert('identity.agent_applications', {
    user_id: agent,
    reference_number: 'AGT-7Q',
    submitted_at: '2026-01-01',
    agent_type: 'builder_representative',
    status: 'submitted',
    pan_number: PRIVATE[2],
    primary_city: 'Hubballi',
  });
  await insert('identity.agent_applications', {
    user_id: builder,
    reference_number: 'AGB-7Q',
    submitted_at: '2026-01-01',
    agent_type: 'builder_representative',
    status: 'approved',
    reviewed_at: '2026-01-02',
  });
  await insert('identity.agent_applications', {
    user_id: builder2,
    reference_number: 'AGB2-7Q',
    submitted_at: '2026-01-01',
    agent_type: 'builder_representative',
    status: 'approved',
    reviewed_at: '2026-01-02',
  });
  const agentDocumentId = await insert('identity.agent_application_documents', {
    application_id: agentApplicationId,
    kind: (await enumOfCheck(pg, 'identity.agent_application_documents', 'kind')) ?? 'pan',
    storage_key: await file('kyc', 'pdf'),
    content_type: 'application/pdf',
    size_bytes: 10,
    original_name: 'agent.pdf',
  });
  await insert('referral.agents', {
    code: 'BNBAUDIT7',
    user_id: agent,
    agent_name: 'AGENT-7Q',
    is_approved: true,
    payout_account_number: PRIVATE[3],
  });
  const withdrawalId = await insert('referral.withdrawals', {
    agent_code: 'BNBAUDIT7',
    points: 10,
    payout_name: 'AGENT-7Q',
    payout_last4: '7700',
    payout_ifsc: 'TEST0000001',
    payout_account_enc: sealAccountNumber(PAYOUT_KEY, 'BNBAUDIT7', PRIVATE[3]!),
  });

  const sellerApplicationId = await insert('identity.seller_applications', {
    user_id: seller,
    reference_number: 'SEL-7Q',
    submitted_at: '2026-01-01',
    status: 'approved',
    reviewed_at: '2026-01-02',
    business_name: 'Audit Traders',
    pan_number: PRIVATE[2],
  });
  // Still waiting, so it is on the staff review queue.
  await insert('identity.seller_applications', {
    user_id: builder2,
    reference_number: 'SELW-7Q',
    submitted_at: '2026-01-01',
    status: 'submitted',
    pan_number: PRIVATE[2],
  });
  const sellerDocumentId = await insert('identity.seller_application_documents', {
    application_id: sellerApplicationId,
    kind: (await enumOfCheck(pg, 'identity.seller_application_documents', 'kind')) ?? 'pan',
    storage_key: await file('kyc', 'pdf'),
    content_type: 'application/pdf',
    size_bytes: 10,
    original_name: 'seller.pdf',
  });
  const sellerId = await insert('identity.sellers', {
    user_id: seller,
    application_id: sellerApplicationId,
    business_name: 'Audit Traders',
    status: 'active',
    commission_bp: 500,
  });
  const rivalApplicationId = await insert('identity.seller_applications', {
    user_id: seller2,
    reference_number: 'SEL2-7Q',
    submitted_at: '2026-01-01',
    status: 'approved',
    reviewed_at: '2026-01-02',
    business_name: 'Rival Traders',
  });
  await insert('identity.sellers', {
    user_id: seller2,
    application_id: rivalApplicationId,
    business_name: 'Rival Traders',
    status: 'active',
    commission_bp: 500,
  });
  await pg.query(`insert into geo.delivery_rates (pincode, base_fee_paise) values ('580021', 100)`);
  await pg.query(
    `insert into identity.seller_pincodes (seller_id, pincode) values ($1, '580021')`,
    [sellerId],
  );
  await pg.query(`insert into catalogue.brands (slug, name) values ('auditbrand', 'Audit Brand')`);
  const skuId = await insert('catalogue.skus', {
    sku_code: 'SKU-7Q',
    name: 'Audit Cement',
    category: (await firstValue(pg, 'select slug from catalogue.categories limit 1'))!,
    brand: 'auditbrand',
    unit: 'bag',
  });
  const offerId = await insert('catalogue.offers', {
    sku_id: skuId,
    seller_id: sellerId,
    price_paise: 40000,
  });
  await insert('catalogue.product_reports', {
    sku_id: skuId,
    reporter_user_id: buyer,
    reason: 'wrong_info',
  });
  await insert('identity.seller_reports', {
    seller_id: sellerId,
    reporter_user_id: buyer,
    reason: 'wrong_info',
  });
  await insert('orders.material_enquiries', {
    user_id: buyer,
    seller_id: sellerId,
    pincode: '580021',
    message: 'MATERIAL-7Q please quote a price',
  });
  const orderId = await insert('orders.orders', {
    order_code: 'ORD-2026-000901',
    user_id: buyer,
    seller_id: sellerId,
    driver_id: driver,
    status: 'dispatched',
    payment_status: 'paid',
    paid_at: new Date().toISOString(),
    gateway_order_id: 'gw-order-7q',
    gateway_payment_id: 'gw-pay-7q',
    delivery_name: 'Site',
    delivery_phone: PHONES.delivery,
    delivery_pincode: '580021',
    delivery_address: PRIVATE[0],
    delivery_slot: 'morning',
    subtotal_paise: 40000,
    gst_paise: 0,
    delivery_paise: 0,
    total_paise: 40000,
    delivery_code: '1234',
  });
  await insert('orders.order_items', {
    order_id: orderId,
    sku_id: skuId,
    sku_code: 'SKU-7Q',
    name: 'Audit Cement',
    unit: 'bag',
    unit_price_paise: 40000,
    gst_rate_bp: 0,
    quantity: 1,
    line_subtotal_paise: 40000,
    line_gst_paise: 0,
    offer_id: offerId,
    seller_id: sellerId,
  });

  // Paid and unassigned: any driver sees the job, none may see who it is for.
  await insert('orders.orders', {
    order_code: 'ORD-2026-000902',
    user_id: quiet,
    seller_id: sellerId,
    status: 'confirmed',
    payment_status: 'paid',
    paid_at: new Date().toISOString(),
    gateway_order_id: 'gw-order-open',
    gateway_payment_id: 'gw-pay-open',
    delivery_name: 'Open site',
    delivery_phone: PHONES.openDelivery,
    delivery_pincode: '580021',
    delivery_address: PRIVATE[0],
    delivery_slot: 'morning',
    subtotal_paise: 40000,
    gst_paise: 0,
    delivery_paise: 0,
    total_paise: 40000,
    delivery_code: '5678',
  });

  for (const [subject_type, subject_code, digits] of [
    ['provider', 'SRV-2026-000901', PHONES.provider],
    ['project', 'PRJ-2026-000901', PHONES.builder],
  ] as const) {
    await insert('reveals.contact_reveals', {
      user_id: buyer,
      subject_type,
      subject_code,
      subject_name: subject_code,
      phone: `+91${digits}`,
      shared_with_owner: true,
    });
  }
  await insert('reveals.contact_reveals', {
    user_id: buyer,
    subject_type: 'listing',
    subject_code: 'PROP-2026-000901',
    subject_name: '2 BHK',
    phone: `+91${PHONES.owner}`,
    secondary_phone: `+91${PHONES.listingSecond}`,
    shared_with_owner: true,
  });
  await insert('reveals.contact_reveals', {
    user_id: quiet,
    subject_type: 'listing',
    subject_code: 'PROP-2026-000901',
    subject_name: '2 BHK',
    phone: `+91${PHONES.owner}`,
    shared_with_owner: false,
  });
  const enquiryId = await insert('reveals.enquiries', {
    user_id: buyer,
    subject_type: 'listing',
    subject_code: 'PROP-2026-000901',
    message: 'LEAD-7Q is this still available',
  });
  await insert('reveals.lead_reports', {
    enquiry_id: enquiryId,
    reporter_user_id: owner,
    reason: 'abusive',
  });
  await insert('support.tickets', {
    ticket_code: 'TKT-7Q',
    user_id: buyer,
    name: 'Person buyer',
    email: 'buyer@example.test',
    phone: PHONES.supportTicket,
    category: 'general',
    message: 'Help me with my account please',
  });
  await insert('blocks.user_blocks', {
    blocker_user_id: owner,
    blocked_user_id: driver,
    label: 'BLOCK-7Q',
  });
  await insert('notifications.notifications', {
    user_id: owner,
    kind: (await enumOfCheck(pg, 'notifications.notifications', 'kind'))!,
    title: 'NOTICE-7Q',
    body: 'Body',
  });
  await insert('audit.entries', {
    actor_user_id: admin,
    action: 'AUDIT-7Q',
    subject_type: 'user',
    subject_id: owner,
    detail: JSON.stringify({ phone: `+91${PHONES.owner}` }),
  });
  const adId = await insert('ads.ads', {
    placement: 'properties_landing',
    advertiser_name: 'AD-7Q',
    headline: 'Cement',
    cta_label: 'See',
    target_url: 'https://example.test/',
    image_key: await file('ads', 'jpg'),
    starts_at: '2020-01-01',
    ends_at: '2099-01-01',
  });

  const productPhotoId = (await file('products', 'webp')).slice('products/'.length, -'.webp'.length);

  return {
    listingId,
    photoId,
    videoId,
    voiceId,
    documentId,
    requirementId,
    projectId,
    projectMediaId,
    providerId,
    portfolioId,
    portfolioFile,
    offeringId,
    checkKind,
    attachmentId,
    jobId,
    agentApplicationId,
    agentDocumentId,
    withdrawalId,
    sellerId,
    sellerApplicationId,
    sellerDocumentId,
    orderId,
    adId,
    productPhotoId,
  };
}

export async function firstValue(pg: PGlite, sql: string, params: unknown[] = []) {
  const { rows } = await pg.query<Record<string, string>>(sql, params);
  return rows[0] && Object.values(rows[0])[0];
}

/** The first allowed value of a text column's CHECK (… = ANY (ARRAY[…])). */
export async function enumOfCheck(pg: PGlite, table: string, column: string) {
  const definition = await firstValue(
    pg,
    `select pg_get_constraintdef(oid) from pg_constraint
      where conrelid = $1::regclass and contype = 'c' and pg_get_constraintdef(oid) like $2`,
    [table, `%(${column} = ANY%`],
  );
  return definition?.match(/'([^']+)'::text/)?.[1];
}

export function buildApp(db: never, storageDir: string, notifications: NotificationsService = undefined as never) {
  const logger = pino({ enabled: false });
  const storage = new StorageService(storageDir);
  const cache = responseCache(undefined, logger, 60);
  const identityRepository = new IdentityRepository(db);
  const identity = new IdentityService(identityRepository, async () => {
    throw new Error('sign-in is not part of this audit');
  });
  const accountDeletion = new AccountDeletionService(
    identity,
    identityRepository,
    accountDeletionModules(
      db,
      { removeFile: (key) => storage.remove(key), onFileRemovalFailed: () => {} },
      notifications,
    ),
  );
  const audit = new AuditRepository(db, logger);
  const referral = new ReferralService(new ReferralRepository(db), audit, {
    key: PAYOUT_KEY,
    identity,
    lockActiveAccount,
    notifications,
  });
  const estateRepository = new EstateRepository(db);
  const applications = new AgentApplicationsRepository(db);
  const estate = new EstateService(estateRepository, audit, notifications, referral, storage, (ownerUserId) => blocks.blockedBy(ownerUserId), undefined, applications);
  const projects = new ProjectsService(new ProjectsRepository(db), storage, async (userId) => {
    const application = await applications.findForUser(userId);
    return application?.status === 'approved' && application.agentType === 'builder_representative';
  }, undefined, audit);

  const estateRouter = createEstateRouter(estate, identity, cache);
  estateRouter.use(createPlacesRouter(new PlacesService(new PlacesRepository(db)), cache));
  estateRouter.use(
    createSavedSearchesRouter(
      new SavedSearchesService(
        new SavedSearchesRepository(db),
        (filters) => estateRepository.searchPublished(filters),
        notifications,
        logger,
      ),
      identity,
    ),
  );
  const revealsRepository = new RevealsRepository(db);
  const requirements = new RequirementsService(
    new RequirementsRepository(db),
    (userId) => revealsRepository.findPhone(userId),
    notifications,
    audit,
  );
  estateRouter.use(createRequirementsRouter(requirements, identity));
  estateRouter.use(
    '/requirements',
    createSubjectReportsRouter(
      '/:code/reports',
      new SubjectReportsService('requirement', new RequirementReportsRepository(db, notifications), audit),
      identity,
    ),
  );
  estateRouter.use(
    '/requirement-responses',
    createSubjectReportsRouter(
      '/:code/reports',
      new SubjectReportsService('response', new ResponseReportsRepository(db), audit),
      identity,
    ),
  );
  estateRouter.use(
    createListingPhotosRouter(new ListingPhotosService(estateRepository, storage), identity),
  );
  estateRouter.use(
    createListingVideoRouter(new ListingVideoService(estateRepository, storage), identity),
  );
  estateRouter.use(
    createListingVideoRouter(
      new ListingVideoService(estateRepository, storage, LISTING_VOICE_OVER),
      identity,
      { single: 'voice-over', files: 'voice-overs' },
    ),
  );
  estateRouter.use(
    createListingDocumentsRouter(
      new ListingDocumentsService(
        new ListingDocumentsRepository(db),
        estateRepository,
        storage,
        audit,
      ),
      identity,
    ),
  );
  estateRouter.use(
    createListingReportsRouter(
      new ListingReportsService(new ListingReportsRepository(db), audit, notifications),
      identity,
    ),
  );

  const geoRepository = new GeoRepository(db);
  const unapplied = new UnappliedPaymentsService(
    new UnappliedPaymentsRepository(db),
    notifications,
    logger,
  );
  const ordersRepository = new OrdersRepository(db);
  const orders = new OrdersService(
    ordersRepository,
    geoRepository,
    notifications,
    logger,
    unapplied,
  );
  const payoutsRepository = new PayoutsRepository(db);
  const payouts = new PayoutsService(payoutsRepository);
  const materialEnquiries = new MaterialEnquiriesService(ordersRepository, notifications, (buyerUserId, sellerUserIds) =>
    blocks.enquiryBlocked(buyerUserId, sellerUserIds),
  );
  const sellers = new SellerService(
    new SellerRepository(db),
    storage,
    notifications,
    orders,
    payouts,
    materialEnquiries,
  );
  const support = new SupportService(new SupportRepository(db), notifications);
  const premium = new PremiumService(new PremiumRepository(db));
  const catalogue = new CatalogueService(new CatalogueRepository(db));
  const refunds = new RefundsService(new RefundsRepository(db), notifications, unapplied);
  const billing = new BillingService(new BillingRepository(db), premium);
  const ordering = new OrderingService(new OrderingRepository(db));
  const ordersRouter = createOrdersRouter(orders, identity, catalogue, ordering, cache, cache, refunds, billing);
  ordersRouter.use('/membership', createBillingRouter(billing, identity));
  ordersRouter.use(createPlayWebhookRouter(billing));
  ordersRouter.use(createAppleWebhookRouter(billing));
  ordersRouter.use(
    createMaterialsRouter(new ShopsService(ordersRepository), materialEnquiries, identity, ordering, cache),
  );
  ordersRouter.use(
    createBulkProductsRouter(catalogue, new ProductPhotosService(new CatalogueRepository(db), storage), identity, audit),
  );
  ordersRouter.use(
    '/catalogue',
    createSubjectReportsRouter(
      '/skus/:code/reports',
      new SubjectReportsService('material', new ProductReportsRepository(db), audit),
      identity,
    ),
  );
  ordersRouter.use(
    '/catalogue/sellers',
    createSubjectReportsRouter(
      '/:code/reports',
      new SubjectReportsService('seller', new SellerReportsRepository(db), audit),
      identity,
    ),
  );

  const servicesStore = new ServicesRepository(db);
  const trades = new TradesService(new TradesRepository(db), notifications);
  const tradesRouter = createTradesRouter(trades, identity, cache);
  tradesRouter.use(
    createSubjectReportsRouter(
      '/:code/reports',
      new SubjectReportsService('provider', new ProviderReportsRepository(db), audit),
      identity,
    ),
  );
  const blocks: BlocksService = new BlocksService(new BlocksRepository(db), {
    lead: (ref, blockerUserId) => reveals.leadBuyer(blockerUserId, ref),
    listing: (ref) => reveals.ownerOf('listing', ref),
    provider: (ref) => reveals.ownerOf('provider', ref),
    project: (ref) => reveals.ownerOf('project', ref),
    builder: (ref) => projects.builderOwner(ref),
    requirement: (ref, blockerUserId) => requirements.postAuthor(blockerUserId, ref),
    response: (ref, blockerUserId) => requirements.responder(blockerUserId, ref),
    answer: (ref, blockerUserId) => requirements.answerer(blockerUserId, ref),
  }, {
    listing: (userIds, limit) => estate.listLiveCodesOf(userIds, limit),
    provider: (userIds, limit) => trades.listLiveCodesOf(userIds, limit),
  });
  const reveals: RevealsService = new RevealsService(
    revealsRepository,
    { listing: estate, provider: trades, project: projects },
    notifications,
    blocks,
    applications,
    { monthlyRevealAllowance: async () => 5 },
  );
  const revealsRouter = createRevealsRouter(reveals, identity);
  revealsRouter.use(
    '/received',
    createSubjectReportsRouter(
      '/:code/reports',
      new SubjectReportsService('lead', leadReportsStore(revealsRepository, reveals), audit),
      identity,
    ),
  );
  const projectsRouter = createProjectsRouter(projects, identity, cache);
  projectsRouter.use(
    createPageReportsRouter(new PageReportsService(new PageReportsRepository(db), audit), identity),
  );

  return createApp(
    logger,
    createIdentityRouter(
      identity,
      accountDeletion,
      new PhoneChangeService(identity, identityRepository, notifications, phoneChangeFollowers),
      new DevicesRepository(db),
    ),
    createReferralRouter(referral, identity),
    estateRouter,
    ordersRouter,
    createGeoRouter(new GeoService(geoRepository), cache),
    tradesRouter,
    createObservabilityRouter(logger),
    createAdminRouter(
      new AdminRepository(db),
      identity,
      audit,
      geoRepository,
      premium,
      sellers,
      support,
      catalogue,
      payouts,
      refunds,
      unapplied,
      new RevenueSheetsRepository(db),
      billing,
      ordering,
    ),
    createPremiumRouter(premium, identity),
    revealsRouter,
    createSellerRouter(sellers, identity),
    createSupportRouter(support, identity),
    createDeliveryRouter(
      new DeliveryService(new DeliveryRepository(db), payoutsRepository, notifications),
      identity,
    ),
    createAgentApplicationsRouter(
      new AgentApplicationsService(applications, storage, notifications),
      identity,
      audit,
    ),
    createServicesRouter(
      new ServicesService(servicesStore, notifications, audit),
      identity,
      servicesStore,
      storage,
      audit,
    ),
    projectsRouter,
    createBlocksRouter(blocks, identity),
    createAdsRouter(new AdsService(new AdsRepository(db), storage, audit), identity, cache),
    createInboxRouter(new InboxRepository(db), new DevicesRepository(db), identity),
  );
}
