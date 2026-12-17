import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { pino } from 'pino';

import { accountDeletionModules } from '../../account-deletion-modules.js';
import { createApp } from '../../app.js';
import { responseCache } from '../../platform/cache/response-cache.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { createObservabilityRouter } from '../../platform/observability/observability.routes.js';
import { StorageService } from '../../platform/storage/storage.service.js';
import { AdminRepository } from '../admin/admin.repository.js';
import { createAdminRouter } from '../admin/admin.routes.js';
import { AuditRepository } from '../admin/audit.repository.js';
import { AdsRepository } from '../ads/ads.repository.js';
import { createAdsRouter } from '../ads/ads.routes.js';
import { AdsService } from '../ads/ads.service.js';
import { BlocksRepository } from '../blocks/blocks.repository.js';
import { createBlocksRouter } from '../blocks/blocks.routes.js';
import { BlocksService } from '../blocks/blocks.service.js';
import { CatalogueRepository } from '../catalogue/catalogue.repository.js';
import { CatalogueService } from '../catalogue/catalogue.service.js';
import { ProductReportsRepository } from '../catalogue/product-reports.repository.js';
import { DeliveryRepository } from '../delivery/delivery.repository.js';
import { createDeliveryRouter } from '../delivery/delivery.routes.js';
import { DeliveryService } from '../delivery/delivery.service.js';
import { ListingDocumentsRepository } from '../estate/documents/listing-documents.repository.js';
import { createListingDocumentsRouter } from '../estate/documents/listing-documents.routes.js';
import { ListingDocumentsService } from '../estate/documents/listing-documents.service.js';
import { EstateRepository } from '../estate/listings/listings.repository.js';
import { createEstateRouter } from '../estate/listings/listings.routes.js';
import { EstateService } from '../estate/listings/listings.service.js';
import { createListingPhotosRouter } from '../estate/photos/listing-photos.routes.js';
import { ListingPhotosService } from '../estate/photos/listing-photos.service.js';
import { createListingVideoRouter } from '../estate/photos/listing-video.routes.js';
import { LISTING_VOICE_OVER, ListingVideoService } from '../estate/photos/listing-video.service.js';
import { PlacesRepository } from '../estate/places/places.repository.js';
import { createPlacesRouter } from '../estate/places/places.routes.js';
import { PlacesService } from '../estate/places/places.service.js';
import { ProjectsRepository } from '../estate/projects/projects.repository.js';
import { createProjectsRouter } from '../estate/projects/projects.routes.js';
import { ProjectsService } from '../estate/projects/projects.service.js';
import { ListingReportsRepository } from '../estate/reports/listing-reports.repository.js';
import { createListingReportsRouter } from '../estate/reports/listing-reports.routes.js';
import { ListingReportsService } from '../estate/reports/listing-reports.service.js';
import { PageReportsRepository } from '../estate/reports/page-reports.repository.js';
import { createPageReportsRouter } from '../estate/reports/page-reports.routes.js';
import { PageReportsService } from '../estate/reports/page-reports.service.js';
import { RequirementsRepository } from '../estate/requirements/requirements.repository.js';
import { createRequirementsRouter } from '../estate/requirements/requirements.routes.js';
import { RequirementsService } from '../estate/requirements/requirements.service.js';
import { SavedSearchesRepository } from '../estate/saved-searches/saved-searches.repository.js';
import { createSavedSearchesRouter } from '../estate/saved-searches/saved-searches.routes.js';
import { SavedSearchesService } from '../estate/saved-searches/saved-searches.service.js';
import { GeoRepository } from '../geo/geo.repository.js';
import { createGeoRouter } from '../geo/geo.routes.js';
import { GeoService } from '../geo/geo.service.js';
import { IdentityRepository } from '../identity/identity.repository.js';
import { AccountDeletionService } from '../identity/account-deletion.service.js';
import { lockActiveAccount } from '../identity/account-lock.js';
import { createIdentityRouter } from '../identity/identity.routes.js';
import { hashSessionToken, IdentityService } from '../identity/identity.service.js';
import { DevicesRepository } from '../notifications/devices.repository.js';
import { createInboxRouter } from '../notifications/inbox.routes.js';
import { InboxRepository } from '../notifications/inbox.repository.js';
import { MaterialEnquiriesService } from '../orders/material-enquiries.service.js';
import { createMaterialsRouter } from '../orders/materials.routes.js';
import { OrdersRepository } from '../orders/orders.repository.js';
import { createOrdersRouter } from '../orders/orders.routes.js';
import { OrdersService } from '../orders/orders.service.js';
import { RefundsRepository } from '../orders/refunds.repository.js';
import { RefundsService } from '../orders/refunds.service.js';
import { ShopsService } from '../orders/shops.service.js';
import { UnappliedPaymentsRepository } from '../orders/unapplied-payments.repository.js';
import { UnappliedPaymentsService } from '../orders/unapplied-payments.service.js';
import { PayoutsRepository } from '../payouts/payouts.repository.js';
import { PayoutsService } from '../payouts/payouts.service.js';
import { PremiumRepository } from '../premium/premium.repository.js';
import { createPremiumRouter } from '../premium/premium.routes.js';
import { PremiumService } from '../premium/premium.service.js';
import { AgentApplicationsRepository } from '../referral/agent-applications.repository.js';
import { createAgentApplicationsRouter } from '../referral/agent-applications.routes.js';
import { AgentApplicationsService } from '../referral/agent-applications.service.js';
import { sealAccountNumber } from '../referral/payout-account.js';
import { ReferralRepository } from '../referral/referral.repository.js';
import { createReferralRouter } from '../referral/referral.routes.js';
import { ReferralService } from '../referral/referral.service.js';
import { createSubjectReportsRouter, SubjectReportsService } from '../reports/subject-reports.js';
import { SellerRepository } from '../seller/seller.repository.js';
import { createSellerRouter } from '../seller/seller.routes.js';
import { SellerService } from '../seller/seller.service.js';
import { SupportRepository } from '../support/support.repository.js';
import { createSupportRouter } from '../support/support.routes.js';
import { SupportService } from '../support/support.service.js';
import { ProviderReportsRepository } from '../trades/provider-reports.repository.js';
import { TradesRepository } from '../trades/trades.repository.js';
import { createTradesRouter } from '../trades/trades.routes.js';
import { TradesService } from '../trades/trades.service.js';
import { ServicesRepository } from '../trades/work/services.repository.js';
import { createServicesRouter } from '../trades/work/services.routes.js';
import { ServicesService } from '../trades/work/services.service.js';
import { RevealsRepository } from './reveals.repository.js';
import { createRevealsRouter } from './reveals.routes.js';
import { RevealsService } from './reveals.service.js';

/**
 * Serializer audit (TASKS-backend 10.1): every GET route of the whole app, called
 * anonymously and as a signed-in stranger (revealed nothing, owns nothing), must not
 * carry anybody's phone number or private field.
 *
 * There is no exemption for anonymous or stranger calls. The only callers allowed to
 * see a number are the `proof` callers below: the owner reading their own data, a party
 * to the record, or staff on a staff route. The proof also shows the seeded record is
 * really reachable, so a 401/404 for the stranger is not a vacuous pass.
 *
 * A new GET route fails this test until a row below calls it.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

/** Ten digits each, nobody else's. The stranger's own number is deliberately not here. */
const PHONES = {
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
type Person =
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
const PRIVATE = ['PRIVATE-ADDRESS-7Q', 'PRIVATE-UNIT-7Q', 'ZZZPA7777Q', '550077007700'];

/** A throwaway key, so the payout-account route can open what the seed sealed. */
const PAYOUT_KEY = Buffer.alloc(32, 7);

type Row = Record<string, unknown>;

async function seed(pg: PGlite, storageDir: string) {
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
  });
  await insert('estate.requirement_responses', {
    requirement_id: requirementId,
    responder_user_id: owner,
    message: 'RESPONSE-7Q I have a matching flat',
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
  await insert('reveals.enquiries', {
    user_id: buyer,
    subject_type: 'listing',
    subject_code: 'PROP-2026-000901',
    message: 'LEAD-7Q is this still available',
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
  };
}

async function firstValue(pg: PGlite, sql: string, params: unknown[] = []) {
  const { rows } = await pg.query<Record<string, string>>(sql, params);
  return rows[0] && Object.values(rows[0])[0];
}

/** The first allowed value of a text column's CHECK (… = ANY (ARRAY[…])). */
async function enumOfCheck(pg: PGlite, table: string, column: string) {
  const definition = await firstValue(
    pg,
    `select pg_get_constraintdef(oid) from pg_constraint
      where conrelid = $1::regclass and contype = 'c' and pg_get_constraintdef(oid) like $2`,
    [table, `%(${column} = ANY%`],
  );
  return definition?.match(/'([^']+)'::text/)?.[1];
}

function buildApp(db: never, storageDir: string) {
  const logger = pino({ enabled: false });
  const storage = new StorageService(storageDir);
  const cache = responseCache(undefined, logger, 60);
  const notifications = undefined as never;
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
  const estate = new EstateService(estateRepository, audit, notifications, referral, storage);
  const applications = new AgentApplicationsRepository(db);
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
  estateRouter.use(
    createRequirementsRouter(
      new RequirementsService(
        new RequirementsRepository(db),
        (userId) => revealsRepository.findPhone(userId),
        notifications,
        audit,
      ),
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
  const materialEnquiries = new MaterialEnquiriesService(ordersRepository, notifications);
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
  const ordersRouter = createOrdersRouter(orders, identity, catalogue, cache, cache, refunds);
  ordersRouter.use(
    createMaterialsRouter(new ShopsService(ordersRepository), materialEnquiries, identity, cache),
  );
  ordersRouter.use(
    '/catalogue',
    createSubjectReportsRouter(
      '/skus/:code/reports',
      new SubjectReportsService('material', new ProductReportsRepository(db), audit),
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
  const blocks: BlocksService = new BlocksService(new BlocksRepository(db), {} as never);
  const reveals = new RevealsService(
    revealsRepository,
    { listing: estate, provider: trades, project: projects },
    notifications,
    blocks,
    applications,
    { monthlyRevealAllowance: async () => 5 },
  );
  const projectsRouter = createProjectsRouter(projects, identity, cache);
  projectsRouter.use(
    createPageReportsRouter(new PageReportsService(new PageReportsRepository(db), audit), identity),
  );

  return createApp(
    logger,
    createIdentityRouter(identity, accountDeletion),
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
    ),
    createPremiumRouter(premium, identity),
    createRevealsRouter(reveals, identity),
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

/**
 * path, who is entitled to it, what their answer must contain, and whose numbers that
 * answer may carry, with the reason beside the row. `null` is an anonymous caller (a
 * public route). The default proof marker is any 200. Staff (`admin` rows) may see any
 * number: that is the staff exemption. Every other answer may carry only what is listed.
 */
type Check = [
  path: string,
  proofAs: Person | null,
  shows?: string,
  mayShow?: (keyof typeof PHONES)[],
  /** Holds the same role as `proofAs` but has no claim on the record. */
  rival?: Person,
];

function checks(ids: Awaited<ReturnType<typeof seed>>): Check[] {
  const L = 'PROP-2026-000901';
  /** The contents of every seeded file. */
  const FILE = 'file-bytes';
  return [
    ['/health', null, 'ok'],

    // Listings and everything hung off them.
    ['/v1/listings/search?city=Hubballi', null, L],
    [`/v1/listings/public/${L}`, null, L],
    [`/v1/listings/public/${L}/similar`, null, 'PROP-2026-000902'],
    ['/v1/listings/shortlist', 'stranger', L],
    // The owner's own second number, on their edit form.
    [`/v1/listings/${ids.listingId}/edit`, 'owner', L, ['listingSecond']],
    ['/v1/listings/', 'owner', L],
    ['/v1/listings/admin/queue', 'admin', 'PROP-2026-000903'],
    [`/v1/listings/photos/${ids.photoId}`, null, FILE],
    [`/v1/listings/${ids.listingId}/photos`, 'owner', ids.photoId],
    [`/v1/listings/videos/${ids.videoId}`, null, FILE],
    [`/v1/listings/${ids.listingId}/video`, 'owner', ids.videoId],
    [`/v1/listings/voice-overs/${ids.voiceId}`, null, FILE],
    [`/v1/listings/${ids.listingId}/voice-over`, 'owner', ids.voiceId],
    [`/v1/listings/documents/${ids.documentId}`, 'owner', FILE],
    [`/v1/listings/admin/${ids.listingId}/documents`, 'admin', 'deed.pdf'],
    [`/v1/listings/${ids.listingId}/documents`, 'owner', 'deed.pdf'],
    ['/v1/listings/admin/reports', 'admin', L],
    ['/v1/listings/sitemap', null, L],
    ['/v1/listings/places', null, 'Hubballi'],
    ['/v1/listings/places/hubballi', null, 'Vidyanagar'],
    ['/v1/listings/places/hubballi/vidyanagar', null, 'Vidyanagar'],
    // share_phone: the buyer chose to show listers they have answered their number. in_app never does.
    ['/v1/listings/requirements?city=Hubballi', 'owner', 'SHAREPHONE-7Q', ['buyer']],
    // Same page: the in_app buyer's number must not be on it.
    ['/v1/listings/requirements?city=Hubballi', 'owner', 'INAPP-REQUIREMENT-7Q', ['buyer']],
    // A lister who has answered nothing sees the requirement and no number.
    ['/v1/listings/requirements?city=Hubballi', 'builder', 'SHAREPHONE-7Q'],
    ['/v1/listings/requirements/mine', 'buyer', 'SHAREPHONE-7Q'],
    [`/v1/listings/requirements/${ids.requirementId}/responses`, 'buyer', 'RESPONSE-7Q'],
    ['/v1/listings/saved-searches', 'owner', 'SAVED-SEARCH-7Q'],

    // Projects and builders.
    ['/v1/projects/search', null, 'PRJ-2026-000901'],
    ['/v1/projects/builders', null, 'Audit Builders'],
    [`/v1/projects/media/${ids.projectMediaId}`, null, FILE],
    ['/v1/projects/admin/queue', 'admin', 'PRJ-2026-000902'],
    ['/v1/projects/my-builder', 'builder', 'Audit Builders'],
    ['/v1/projects/mine', 'builder', 'PRJ-2026-000901'],
    [`/v1/projects/${ids.projectId}`, 'builder', 'PRJ-2026-000901', [], 'builder2'],
    ['/v1/projects/public/PRJ-2026-000901', null, 'PRJ-2026-000901'],
    ['/v1/projects/builders/audit-builders', null, 'Audit Builders'],
    ['/v1/projects/admin/reports', 'admin', 'PRJ-2026-000901'],

    // Providers, services and experts.
    ['/v1/providers/search?city=Hubballi', null, 'SRV-2026-000901'],
    ['/v1/providers/category-counts?city=Hubballi', null, 'plumbers'],
    ['/v1/providers/SRV-2026-000901', null, 'SRV-2026-000901'],
    ['/v1/providers/mine', 'provider', 'SRV-2026-000901'],
    ['/v1/providers/mine/SRV-2026-000901/interests', 'provider', 'INTEREST-7Q', [], 'provider2'],
    ['/v1/providers/me/interests', 'buyer', 'INTEREST-7Q'],
    ['/v1/providers/admin/reports', 'admin', 'SRV-2026-000901'],
    ['/v1/services/catalogue', null, 'plumbers'],
    ['/v1/services/offerings?providerCode=SRV-2026-000901', null, 'OFFERING-7Q'],
    ['/v1/services/workspace', 'buyer', 'REQUEST-7Q'],
    ['/v1/services/workspace', 'provider', 'REQUEST-7Q', [], 'provider2'],
    [`/v1/services/jobs/${ids.jobId}/session`, 'provider', undefined, [], 'provider2'],
    ['/v1/services/admin/workspace', 'admin', 'REQUEST-7Q'],
    ['/v1/services/admin/catalogue', 'admin', 'plumbers'],
    ['/v1/services/admin/providers', 'admin'],
    ['/v1/services/admin/enquiries', 'admin', 'ENQUIRY-7Q'],
    [`/v1/services/attachments/${ids.attachmentId}`, 'buyer', FILE, [], 'provider2'],
    ['/v1/services/experts', null, 'SRV-2026-000901'],
    ['/v1/services/professionals/SRV-2026-000901', null, 'PORTFOLIO-7Q'],
    [`/v1/services/portfolio/${ids.portfolioId}/image/${ids.portfolioFile}`, null, FILE],
    [`/v1/services/jobs/${ids.jobId}/session`, 'buyer'],
    [
      `/v1/services/professionals/${ids.providerId}/settings`,
      'provider',
      'EXPERT-7Q',
      [],
      'provider2',
    ],
    [`/v1/services/providers/${ids.providerId}/checks`, 'provider', 'CHECK-7Q', [], 'provider2'],
    [
      `/v1/services/providers/${ids.providerId}/checks/${ids.checkKind}/file`,
      'provider',
      FILE,
      [],
      'provider2',
    ],
    [`/v1/services/admin/providers/${ids.providerId}/checks`, 'admin', 'CHECK-7Q'],
    [`/v1/services/admin/providers/${ids.providerId}/checks/identity/reference`, 'admin'],
    [`/v1/services/admin/providers/${ids.providerId}/checks/${ids.checkKind}/file`, 'admin', FILE],

    // Materials, orders, delivery, seller.
    ['/v1/catalogue/skus', null, 'SKU-7Q'],
    ['/v1/catalogue/categories', null],
    ['/v1/catalogue/sellers?pincode=580021', null, 'Audit Traders'],
    [`/v1/catalogue/sellers/${ids.sellerId}?pincode=580021`, null, 'Audit Traders'],
    ['/v1/catalogue/skus/SKU-7Q/sellers?pincode=580021', null, 'Audit Traders'],
    // A product's options for the pickers: catalogue data only.
    ['/v1/catalogue/skus/SKU-7Q/options', null, 'group'],
    ['/v1/catalogue/admin/reports', 'admin', 'SKU-7Q'],
    // The buyer's own delivery number.
    ['/v1/orders', 'buyer', 'ORD-2026-000901', ['delivery']],
    // The buyer's own delivery number.
    ['/v1/orders/ORD-2026-000901', 'buyer', 'ORD-2026-000901', ['delivery']],
    // The assigned driver must be able to call the delivery.
    ['/v1/delivery/orders', 'driver', 'ORD-2026-000901', ['delivery']],
    // Another driver: the open job is listed without its number.
    ['/v1/delivery/orders', 'driver2', 'ORD-2026-000902'],
    ['/v1/seller/applications/mine', 'seller', 'SEL-7Q'],
    ['/v1/seller/applications/documents', 'seller', 'seller.pdf'],
    // An applicant choosing what to sell: the catalogue, before they are a seller.
    ['/v1/seller/applications/products', 'stranger', 'SKU-7Q'],
    ['/v1/seller/me', 'seller', 'Audit Traders'],
    ['/v1/seller/products', 'seller', 'SKU-7Q'],
    ['/v1/seller/orders', 'seller', 'ORD-2026-000901', [], 'seller2'],
    ['/v1/seller/statement', 'seller'],
    // Sending an enquiry shares the buyer's number with the chosen seller (said on the form).
    ['/v1/seller/enquiries', 'seller', 'MATERIAL-7Q', ['buyer'], 'seller2'],

    // Account, inbox, reveals, referral.
    ['/v1/auth/verification', 'owner'],
    // The caller's own account.
    ['/v1/auth/me', 'owner', PHONES.owner, ['owner']],
    ['/v1/auth/me/deletion', 'owner'],
    ['/v1/notifications/', 'owner', 'NOTICE-7Q'],
    ['/v1/blocks/', 'owner', 'BLOCK-7Q'],
    ['/v1/premium/', null],
    // The buyer revealed this listing: the one place a locked number is unlocked.
    [
      '/v1/contact-reveals/',
      'buyer',
      PHONES.owner,
      ['owner', 'listingSecond', 'provider', 'builder'],
    ],
    // A revealer who shared their number with the owner. `quiet` did not, and must not appear.
    ['/v1/contact-reveals/received', 'owner', PHONES.buyer, ['buyer']],
    ['/v1/contact-reveals/received', 'owner', 'LEAD-7Q', ['buyer']],
    ['/v1/contact-reveals/received', 'provider', PHONES.buyer, ['buyer']],
    ['/v1/contact-reveals/received', 'builder', PHONES.buyer, ['buyer']],
    ['/v1/contact-reveals/received/counts', 'owner'],
    ['/v1/referral/me', 'agent'],
    ['/v1/referral/me/payout-account', 'agent'],
    ['/v1/referral/agents/me', 'agent', 'AGENT-7Q'],
    ['/v1/referral/codes/BNBAUDIT7', 'owner'],
    ['/v1/referral/admin/overview', 'admin', 'BNBAUDIT7'],
    [`/v1/referral/admin/withdrawals/${ids.withdrawalId}/payout-account`, 'admin'],
    ['/v1/agent-applications/mine', 'agent', 'AGT-7Q'],
    ['/v1/agent-applications/documents', 'agent', 'agent.pdf'],
    ['/v1/agent-applications/admin', 'admin', 'AGT-7Q'],
    ['/v1/agent-applications/admin/approved', 'admin', 'AGB-7Q'],
    [`/v1/agent-applications/admin/${ids.agentApplicationId}/documents`, 'admin', 'agent.pdf'],
    [`/v1/agent-applications/admin/documents/${ids.agentDocumentId}/file`, 'admin', FILE],

    // Geo and ads.
    ['/v1/geo/suggest?q=Vidya', null],
    ['/v1/geo/areas?district=Dharwad', null],
    ['/v1/geo/nearest?lat=15.36&lng=75.12', null],
    ['/v1/geo/pincodes/580021', null, 'Dharwad'],
    ['/v1/ads/admin', 'admin', 'AD-7Q'],
    ['/v1/ads/?placement=properties_landing', null, 'AD-7Q'],
    [`/v1/ads/${ids.adId}/click`, null],
    [`/v1/ads/${ids.adId}/image`, null, FILE],

    // The admin console.
    ['/v1/admin/overview', 'admin'],
    ['/v1/admin/kyc-queue', 'admin'],
    ['/v1/admin/audit-log', 'admin', 'AUDIT-7Q'],
    ['/v1/admin/delivery-areas', 'admin'],
    ['/v1/admin/support-tickets', 'admin', 'TKT-7Q'],
    ['/v1/admin/seller-applications?status=approved', 'admin', 'SEL-7Q'],
    [`/v1/admin/seller-applications/${ids.sellerApplicationId}/documents`, 'admin', 'seller.pdf'],
    [`/v1/admin/seller-applications/documents/${ids.sellerDocumentId}/file`, 'admin', FILE],
    ['/v1/admin/categories', 'admin'],
    ['/v1/admin/payouts/settings', 'admin'],
    ['/v1/admin/payouts/balances', 'admin'],
    ['/v1/admin/payouts/due', 'admin'],
    ['/v1/admin/brands', 'admin'],
    ['/v1/admin/products', 'admin', 'SKU-7Q'],
    // Products with options: catalogue data only, and none seeded here.
    ['/v1/admin/product-groups', 'admin'],
    ['/v1/admin/product-group-suggestions', 'admin'],
    ['/v1/admin/sellers', 'admin', 'Audit Traders'],
    ['/v1/admin/listings', 'admin', L],
    ['/v1/admin/deliveries', 'admin', 'ORD-2026-000901'],
    ['/v1/admin/users', 'admin', PHONES.owner],
    ['/v1/admin/ledger', 'admin'],
    ['/v1/admin/unapplied-payments', 'admin'],
    ['/v1/admin/premium', 'admin'],
  ];
}

/** Routes a signed-in stranger is answered on by design, and what they get. Still swept above. */
const OWN = 'answers about the caller only';
const OPEN_TO_SIGNED_IN: Record<string, string> = {
  '/v1/listings/shortlist': OWN,
  '/v1/listings/': OWN,
  '/v1/listings/requirements/mine': OWN,
  '/v1/listings/saved-searches': OWN,
  '/v1/projects/mine': OWN,
  '/v1/providers/mine': OWN,
  '/v1/providers/me/interests': OWN,
  '/v1/services/workspace': OWN,
  '/v1/orders': OWN,
  '/v1/seller/applications/mine': OWN,
  // The catalogue for an applicant: products only, no seller's price or number.
  '/v1/seller/applications/products': 'the catalogue, with nothing of anybody’s own on it',
  '/v1/auth/verification': OWN,
  '/v1/auth/me': OWN,
  '/v1/auth/me/deletion': OWN,
  '/v1/notifications/': OWN,
  '/v1/blocks/': OWN,
  '/v1/contact-reveals/': OWN,
  '/v1/contact-reveals/received': OWN,
  '/v1/contact-reveals/received/counts': OWN,
  '/v1/referral/agents/me': OWN,
  '/v1/agent-applications/mine': OWN,
  '/v1/referral/codes/BNBAUDIT7': 'any signed-in user may look up a referral code: name only',
};

interface Layer {
  route?: { path: string; methods: Record<string, boolean>; stack: { handle: Handler }[] };
  handle: { stack?: Layer[] };
}
type Handler = (request: unknown, response: unknown, next: unknown) => unknown;

/** Every GET route the app has registered, each wrapped to record that it was reached. */
function watchGetRoutes(stack: Layer[], reached: Set<string>, found: string[] = []) {
  for (const layer of stack) {
    if (layer.route?.methods.get) {
      const name = `${found.length}: ${layer.route.path}`;
      found.push(name);
      const first = layer.route.stack[0]!;
      const original = first.handle;
      first.handle = (request, response, next) => {
        reached.add(name);
        return original(request, response, next);
      };
    } else if (layer.handle.stack) {
      watchGetRoutes(layer.handle.stack, reached, found);
    }
  }
  return found;
}

/** The walk only sees what this file wires up, so the wiring must match the server's. */
test('the audited app mounts every router main.ts does', async () => {
  const here = fileURLToPath(import.meta.url);
  const routers = async (file: string) =>
    ((await readFile(file, 'utf8')).match(/\bcreate\w+Router\(/g) ?? []).sort();
  assert.deepEqual(await routers(here), await routers(join(dirname(here), '../../main.ts')));
});

test('no GET route hands a phone number or private field to anonymous or a stranger', async (t) => {
  const storageDir = await mkdtemp(join(tmpdir(), 'bnb-audit-'));
  t.after(() => rm(storageDir, { recursive: true, force: true }));
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const ids = await seed(pg, storageDir);

  const app = buildApp(db as never, storageDir);
  const reached = new Set<string>();
  const registered = watchGetRoutes((app.router as unknown as { stack: Layer[] }).stack, reached);
  const server = app.listen(0);
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;

  const call = async (path: string, who: Person | null) => {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      redirect: 'manual',
      headers: who ? { authorization: `Bearer token-${who}` } : {},
    });
    const headers = [...response.headers]
      .filter(([name]) => name === 'location' || name === 'content-disposition')
      .join(' ');
    return { status: response.status, body: `${headers} ${await response.text()}` };
  };

  const problems: string[] = [];
  for (const [path, proofAs, shows, mayShow = [], rival] of checks(ids)) {
    const route = path.split('?')[0]!;
    // Everyone unentitled goes first, before a proof call can fill any cache.
    for (const who of [null, 'stranger' as const, ...(rival ? [rival] : [])]) {
      const { status, body } = await call(path, who);
      const label = `${who ?? 'anonymous'} ${path} -> ${status}`;
      if (status >= 500) problems.push(`${label}: server error ${body.slice(0, 200)}`);
      // A route that needs an entitled caller must turn everyone else away.
      const isRival = who !== null && who === rival;
      const isOpen = proofAs === null || (who === 'stranger' && route in OPEN_TO_SIGNED_IN);
      if (isRival) {
        // A rival passes the role gate, so 401/403 here would prove nothing about ownership.
        if (status !== 200 && status !== 404) {
          problems.push(`${label}: not stopped by ownership ${body.slice(0, 200)}`);
        }
      } else if (!isOpen && ![401, 403, 404].includes(status)) {
        problems.push(`${label}: not refused`);
      }
      // A public route must really answer them, or the sweep below sees nothing.
      if (
        proofAs === null &&
        ((status !== 200 && status !== 302) || (shows && !body.includes(shows)))
      ) {
        problems.push(`${label}: public route did not return ${shows ?? 'success'}`);
      }
      // Their own page must not show the record the entitled caller sees.
      if (who && proofAs && proofAs !== 'stranger' && status === 200 && shows) {
        if (body.includes(shows)) problems.push(`${label}: shows somebody else's ${shows}`);
      }
      // Digits only, so "+91 98111 22233" and "98111-22233" are caught too.
      const digits = body.replace(/\D/g, '');
      for (const [name, phone] of Object.entries(PHONES)) {
        if (digits.includes(phone)) problems.push(`${label}: LEAKS the ${name} phone`);
      }
      for (const value of PRIVATE) {
        if (body.includes(value)) problems.push(`${label}: LEAKS private ${value}`);
      }
    }

    const proof = await call(path, proofAs);
    if (proofAs !== 'admin') {
      const digits = proof.body.replace(/\D/g, '');
      for (const [name, phone] of Object.entries(PHONES)) {
        if (digits.includes(phone) && !(mayShow as string[]).includes(name)) {
          problems.push(`proof ${proofAs ?? 'anonymous'} ${path}: LEAKS the ${name} phone`);
        }
      }
    }
    const ok = proof.status === 200 || proof.status === 302;
    if (!ok || (shows && !proof.body.includes(shows))) {
      problems.push(
        `proof ${proofAs ?? 'anonymous'} ${path} -> ${proof.status}, wanted ${shows ?? 'success'}: ${proof.body.slice(0, 200)}`,
      );
    }
  }

  assert.deepEqual(problems, []);
  assert.deepEqual(
    registered.filter((name) => !reached.has(name)),
    [],
    'GET routes this audit never calls: add them to checks()',
  );
});
