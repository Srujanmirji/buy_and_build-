import { ServicesRepository } from './modules/trades/work/services.repository.js';
import { ServicesService } from './modules/trades/work/services.service.js';
import { createServicesRouter } from './modules/trades/work/services.routes.js';
import { mkdir } from 'node:fs/promises';
import pino from 'pino';
import { connectRedis, forgetCached, responseCache } from './platform/cache/response-cache.js';
import { R2Blobs, r2Settings } from './platform/storage/r2-blobs.js';
import { assertLocalData } from './platform/runtime/local-data-guard.js';
import { StorageService } from './platform/storage/storage.service.js';
import { oneAtATime, queueFileDeletion, sweepFileDeletions } from './modules/files/file-deletions.js';
import { NotificationsRepository } from './modules/notifications/notifications.repository.js';
import { NotificationsService } from './modules/notifications/notifications.service.js';
import { InboxRepository } from './modules/notifications/inbox.repository.js';
import { DevicesRepository } from './modules/notifications/devices.repository.js';
import { sendPushes } from './modules/notifications/push-sender.js';
import { PushRepository } from './modules/notifications/push.repository.js';
import { PushService, startPushSweeper } from './modules/notifications/push.service.js';
import { createInboxRouter } from './modules/notifications/inbox.routes.js';

import { IdentityRepository } from './modules/identity/identity.repository.js';
import { createIdentityRouter } from './modules/identity/identity.routes.js';
import { IdentityService, otpTextCapFromEnv } from './modules/identity/identity.service.js';
import { parseHeadAdminPhones } from './modules/identity/staff-roles.js';
import { reviewerLoginFromEnv } from './modules/identity/reviewer-login.js';
import { AccountDeletionService } from './modules/identity/account-deletion.service.js';
import { accountDeletionModules } from './account-deletion-modules.js';
import { ProductReportsRepository } from './modules/catalogue/product-reports.repository.js';
import { ProviderReportsRepository } from './modules/trades/provider-reports.repository.js';
import { SubjectReportsService, createSubjectReportsRouter } from './modules/reports/subject-reports.js';
import { verifyDevAccessToken } from './modules/identity/dev-verifier.js';
import {
  sendMsg91Otp,
  verifyMsg91AccessToken,
  verifyMsg91Otp,
} from './modules/identity/msg91.client.js';
import { EstateRepository } from './modules/estate/listings/listings.repository.js';
import { createEstateRouter, publicListingPaths } from './modules/estate/listings/listings.routes.js';
import { createListingPhotosRouter } from './modules/estate/photos/listing-photos.routes.js';
import { createSavedSearchesRouter } from './modules/estate/saved-searches/saved-searches.routes.js';
import { RequirementsRepository } from './modules/estate/requirements/requirements.repository.js';
import { createRequirementsRouter } from './modules/estate/requirements/requirements.routes.js';
import { RequirementsService } from './modules/estate/requirements/requirements.service.js';
import { SavedSearchesRepository } from './modules/estate/saved-searches/saved-searches.repository.js';
import { SavedSearchesService } from './modules/estate/saved-searches/saved-searches.service.js';
import { createListingVideoRouter } from './modules/estate/photos/listing-video.routes.js';
import { LISTING_VOICE_OVER, ListingVideoService, sweepAbandonedUploads } from './modules/estate/photos/listing-video.service.js';
import { ListingReportsRepository } from './modules/estate/reports/listing-reports.repository.js';
import { createPlacesRouter } from './modules/estate/places/places.routes.js';
import { ProjectsRepository } from './modules/estate/projects/projects.repository.js';
import { createProjectsRouter } from './modules/estate/projects/projects.routes.js';
import { ProjectsService } from './modules/estate/projects/projects.service.js';
import { PlacesRepository } from './modules/estate/places/places.repository.js';
import { PlacesService } from './modules/estate/places/places.service.js';
import { createListingDocumentsRouter } from './modules/estate/documents/listing-documents.routes.js';
import { ListingDocumentsRepository } from './modules/estate/documents/listing-documents.repository.js';
import { ListingDocumentsService } from './modules/estate/documents/listing-documents.service.js';
import { createListingReportsRouter } from './modules/estate/reports/listing-reports.routes.js';
import { ListingReportsService } from './modules/estate/reports/listing-reports.service.js';
import { ListingPhotosService } from './modules/estate/photos/listing-photos.service.js';
import { createGeoRouter } from './modules/geo/geo.routes.js';
import { createAdminRouter } from './modules/admin/admin.routes.js';
import { RevenueSheetsRepository } from './modules/admin/revenue-sheets.repository.js';
import { cashfreeSetupProblem, readCashfreeConfig } from './modules/payments/cashfree.js';
import { RefundsRepository } from './modules/orders/refunds.repository.js';
import { RefundsService } from './modules/orders/refunds.service.js';
import { UnappliedPaymentsRepository } from './modules/orders/unapplied-payments.repository.js';
import { UnappliedPaymentsService } from './modules/orders/unapplied-payments.service.js';
import { DeliveryRepository } from './modules/delivery/delivery.repository.js';
import { PayoutsRepository } from './modules/payouts/payouts.repository.js';
import { PayoutsService } from './modules/payouts/payouts.service.js';
import { DeliveryService } from './modules/delivery/delivery.service.js';
import { createDeliveryRouter } from './modules/delivery/delivery.routes.js';
import { CatalogueRepository } from './modules/catalogue/catalogue.repository.js';
import { CatalogueService } from './modules/catalogue/catalogue.service.js';
import { createBulkProductsRouter } from './modules/catalogue/bulk-products.routes.js';
import { ProductPhotosService } from './modules/catalogue/product-photos.service.js';
import { AdminRepository } from './modules/admin/admin.repository.js';
import { AuditRepository } from './modules/admin/audit.repository.js';
import { createObservabilityRouter } from './platform/observability/observability.routes.js';
import { createTradesRouter } from './modules/trades/trades.routes.js';
import { TradesRepository } from './modules/trades/trades.repository.js';
import { TradesService } from './modules/trades/trades.service.js';
import { GeoRepository } from './modules/geo/geo.repository.js';
import { PremiumRepository } from './modules/premium/premium.repository.js';
import { RevealsRepository } from './modules/reveals/reveals.repository.js';
import { RequirementReportsRepository, ResponseReportsRepository } from './modules/estate/reports/requirement-reports.repository.js';
import { leadReportsStore } from './modules/reveals/lead-reports.js';
import { SellerRepository } from './modules/seller/seller.repository.js';
import { SupportRepository } from './modules/support/support.repository.js';
import { createSupportRouter } from './modules/support/support.routes.js';
import { SupportService } from './modules/support/support.service.js';
import { createSellerRouter } from './modules/seller/seller.routes.js';
import { SellerService } from './modules/seller/seller.service.js';
import { createRevealsRouter } from './modules/reveals/reveals.routes.js';
import { BlocksRepository } from './modules/blocks/blocks.repository.js';
import { AdsRepository } from './modules/ads/ads.repository.js';
import { createAdsRouter } from './modules/ads/ads.routes.js';
import { AdsService } from './modules/ads/ads.service.js';
import { createBlocksRouter } from './modules/blocks/blocks.routes.js';
import { BlocksService } from './modules/blocks/blocks.service.js';
import { PageReportsRepository } from './modules/estate/reports/page-reports.repository.js';
import { createPageReportsRouter } from './modules/estate/reports/page-reports.routes.js';
import { PageReportsService } from './modules/estate/reports/page-reports.service.js';
import { RevealsService } from './modules/reveals/reveals.service.js';
import { BillingRepository } from './modules/billing/billing.repository.js';
import { createBillingRouter } from './modules/billing/billing.routes.js';
import { createAppleWebhookRouter } from './modules/billing/apple-webhook.routes.js';
import { createPlayWebhookRouter } from './modules/billing/play-webhook.routes.js';
import { BillingService } from './modules/billing/billing.service.js';
import { createPremiumRouter } from './modules/premium/premium.routes.js';
import { PremiumService } from './modules/premium/premium.service.js';
import { GeoService } from './modules/geo/geo.service.js';
import { createOrdersRouter } from './modules/orders/orders.routes.js';
import { createMaterialsRouter } from './modules/orders/materials.routes.js';
import { MaterialEnquiriesService } from './modules/orders/material-enquiries.service.js';
import { ShopsService } from './modules/orders/shops.service.js';
import { OrdersRepository } from './modules/orders/orders.repository.js';
import { OrdersService } from './modules/orders/orders.service.js';
import { EstateService } from './modules/estate/listings/listings.service.js';
import { AgentApplicationsRepository } from './modules/referral/agent-applications.repository.js';
import { createAgentApplicationsRouter } from './modules/referral/agent-applications.routes.js';
import { AgentApplicationsService } from './modules/referral/agent-applications.service.js';
import { ReferralRepository } from './modules/referral/referral.repository.js';
import { createReferralRouter } from './modules/referral/referral.routes.js';
import { lockActiveAccount } from './modules/identity/account-lock.js';
import { readPayoutAccountKey } from './modules/referral/payout-account.js';
import { readSealKey } from './platform/crypto/seal.js';
import { ReferralService } from './modules/referral/referral.service.js';
import { createApp } from './app.js';
import { database, databasePool, pingDatabase } from './platform/database/database.js';
import { logLostConnections } from './platform/database/lost-connections.js';
import { serializeError } from './platform/observability/error-serializer.js';
import { startRuntimeStats } from './platform/observability/runtime-stats.js';
import { UpstreamServiceError } from './platform/http/app-error.js';

const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  serializers: { err: serializeError },
});
logLostConnections(databasePool, logger);
const port = Number.parseInt(process.env.PORT ?? '4000', 10);
const msg91AuthKey = process.env.MSG91_AUTH_KEY?.trim();

if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}

/**
 * Sign-in needs the MSG91 key; browsing listings does not. Without the key the
 * API still boots and every public page works, while sign-in answers that it is
 * unavailable — rather than the whole marketplace being down for want of SMS.
 */
async function signInUnavailable(): Promise<string> {
  throw new UpstreamServiceError('OTP_PROVIDER_UNAVAILABLE', 'Sign-in is not available yet');
}

// Local-only escape hatch from real SMS. Guarded twice, and the second guard
// is fatal rather than a silent downgrade: a bypass that quietly disables
// itself in production would be worse than one that refuses to boot, because
// nobody would notice it had ever been set.
const useDevAuthBypass = process.env.AUTH_DEV_BYPASS === '1';

if (useDevAuthBypass && process.env.NODE_ENV === 'production') {
  throw new Error('AUTH_DEV_BYPASS must never be set in production — it disables OTP verification');
}

/**
 * Where uploaded files live — a directory, on a Railway volume in production.
 *
 * Required in production and defaulted locally, because a teammate cloning this
 * repo should not have to configure storage before the server will boot. The
 * directory is created at startup rather than on first upload: an unwritable
 * volume should fail the deploy, not the first driver trying to prove he
 * delivered something.
 */
const storageRoot = process.env.STORAGE_ROOT?.trim();
// R2 needs its four settings and the switch: the settings can be in place
// (for the copy script) before the API moves its files over.
const r2 = process.env.FILE_STORAGE?.trim() === 'r2' ? r2Settings(process.env) : null;
if (process.env.FILE_STORAGE?.trim() === 'r2' && !r2) {
  throw new Error('FILE_STORAGE=r2 needs R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET');
}

if (r2) assertLocalData('bucket', r2.bucket);

if (!r2 && !storageRoot && process.env.NODE_ENV === 'production') {
  throw new Error('STORAGE_ROOT or the R2 settings are required in production — files need somewhere to live');
}

const storagePath = storageRoot || '.storage';
if (!r2) await mkdir(storagePath, { recursive: true });

const storage = new StorageService(r2 ? new R2Blobs(r2) : storagePath, async (key, error) => {
  logger.warn({ err: error, storageKey: key }, 'file not deleted; queued to try again');
  // Logged, not thrown: it would replace the answer, or the error, the person should get.
  await queueFileDeletion(database, [key]).catch((failed: unknown) =>
    logger.error({ err: failed, storageKey: key }, 'file not deleted and not queued'),
  );
});

logger.info(r2 ? { bucket: r2.bucket } : { storagePath }, r2 ? 'file storage ready: R2' : 'file storage ready: disk');

// Sending a code server-side needs a DLT-approved template registered with
// MSG91. Absent until the client's DLT registration completes.
const msg91TemplateId = process.env.MSG91_OTP_TEMPLATE_ID?.trim();

// App store reviewers cannot receive our SMS. Off unless both variables are
// set; half-set or weak stops the boot.
const reviewerLogin = reviewerLoginFromEnv(process.env);
if (reviewerLogin) {
  logger.info(`reviewer sign-in is ON for the number ending ${reviewerLogin.phone.slice(-2)}`);
}

const headAdminPhones = parseHeadAdminPhones(process.env.HEAD_ADMIN_PHONES);
if (headAdminPhones.length > 0) {
  logger.info({ count: headAdminPhones.length }, 'protected head admin phone(s) configured');
}

const identityRepository = new IdentityRepository(database);
const identityService = new IdentityService(
  identityRepository,
  useDevAuthBypass
    ? verifyDevAccessToken
    : msg91AuthKey
      ? (accessToken) => verifyMsg91AccessToken(accessToken, msg91AuthKey)
      : signInUnavailable,
  /**
   * The app's path. Needs a template id as well as the auth key, because the
   * server is doing the sending now rather than the browser widget — so it is
   * absent until both are configured rather than half-working.
   */
  msg91AuthKey && msg91TemplateId
    ? {
        send: (phone) => sendMsg91Otp(phone, msg91AuthKey, msg91TemplateId),
        verify: (phone, code) => verifyMsg91Otp(phone, code, msg91AuthKey),
      }
    : undefined,
  reviewerLogin ?? undefined,
  headAdminPhones,
  { ...otpTextCapFromEnv(process.env), logger },
);

if (!msg91AuthKey && !useDevAuthBypass) {
  logger.warn('MSG91_AUTH_KEY is not set — sign-in is unavailable until it is.');
}

if (useDevAuthBypass) {
  logger.warn('AUTH_DEV_BYPASS=1 — OTP verification is DISABLED. Never run this in production.');
}

// Which money is live is the first thing to check after a deploy, so it is
// said at startup rather than discovered at the first failed checkout.
{
  const problem = cashfreeSetupProblem();
  const cashfree = readCashfreeConfig();
  if (problem) logger.error(`Cashfree is switched OFF: ${problem}.`);
  else if (cashfree) {
    logger.info(
      { mode: cashfree.mode, returnsTo: cashfree.siteOrigin ?? null },
      'Cashfree payments are on',
    );
  } else logger.warn('Cashfree keys are not set — online payment is unavailable until they are.');
  if (process.env.MATERIALS_ORDERING?.trim() !== 'true') {
    logger.info('MATERIALS_ORDERING is not "true" — only admins can place or pay for orders.');
  }
}

/**
 * One notifier, shared. It writes inside the caller's transaction and talks
 * to no network — the push is sent after commit, from the row.
 */
const notificationsService = new NotificationsService(new NotificationsRepository());

// Optional: without REDIS_URL (local dev, tests) public reads go straight to Postgres.
const redisUrl = process.env.REDIS_URL?.trim();
const PUBLIC_READ_TTL_SECONDS = 60;
/** Categories, pincodes, city and locality pages: they change in minutes, not seconds. */
const RARE_READ_TTL_SECONDS = 600;
// One connection, shared by every public read that is cached.
const cacheStore = redisUrl ? connectRedis(redisUrl, logger) : undefined;

// A take-down, pause, sale, report hide, erasure or delete is not served from Redis for the rest of the TTL.
const forgetListing = (listingCode: string) => forgetCached(cacheStore, logger, publicListingPaths(listingCode));

// Each module erases its own part, in identity's one transaction.
const accountDeletion = new AccountDeletionService(
  identityService,
  identityRepository,
  accountDeletionModules(
    database,
    {
      removeFile: (key) => storage.remove(key),
      onFileRemovalFailed: (key, error) =>
        logger.error({ err: error, storageKey: key }, 'account deletion: file left in storage'),
    },
    notificationsService,
    forgetListing,
  ),
);
const identityRouter = createIdentityRouter(identityService, accountDeletion);

// One recorder, shared: every admin action lands in the same log.
const auditRepository = new AuditRepository(database, logger);

// Agents' payout account numbers are sealed with this key. Without it the API
// still runs: saving or revealing an account says it is unavailable.
const payoutAccountKey = readPayoutAccountKey();
// PANs are sealed with this one (identity-numbers.ts). Read here so a malformed
// key stops the boot; when it is missing the API still runs, and taking a PAN
// says it is unavailable.
if (!readSealKey(process.env, 'IDENTITY_NUMBER_KEY')) {
  logger.warn('IDENTITY_NUMBER_KEY is not set — sellers, agents and providers cannot send a PAN.');
}
if (!payoutAccountKey) {
  logger.warn('PAYOUT_ACCOUNT_KEY is not set — agents cannot save a payout bank account.');
}
const referralService = new ReferralService(new ReferralRepository(database), auditRepository, {
  key: payoutAccountKey,
  identity: identityService,
  lockActiveAccount,
  notifications: notificationsService,
});
const referralRouter = createReferralRouter(referralService, identityService);

const estateRepository = new EstateRepository(database);
const builderApplications = new AgentApplicationsRepository(database);
const estateService = new EstateService(
  estateRepository,
  auditRepository,
  notificationsService,
  referralService,
  storage,
  (ownerUserId) => blocksService.blockedBy(ownerUserId),
  logger,
  builderApplications,
  forgetListing,
);
/** Decided 2026-11-04: only approved builder or developer representatives post projects. */
const BUILDER_AGENT_TYPES = new Set(['builder_representative', 'developer_representative']);
const projectsService = new ProjectsService(new ProjectsRepository(database), storage, async (userId) => {
  const application = await builderApplications.findForUser(userId);
  return application?.status === 'approved' && BUILDER_AGENT_TYPES.has(application.agentType);
}, notificationsService, auditRepository);

const publicReadCache = responseCache(cacheStore, logger, PUBLIC_READ_TTL_SECONDS);
// Also kept by browsers and Vercel's edge, so most of these never reach the API.
const rareReadCache = responseCache(cacheStore, logger, RARE_READ_TTL_SECONDS, { shareable: true });
const listingVideos = new ListingVideoService(estateRepository, storage);
const listingVoiceOvers = new ListingVideoService(estateRepository, storage, LISTING_VOICE_OVER);
const estateRouter = createEstateRouter(
  estateService,
  identityService,
  publicReadCache,
);
// City and locality pages. First, so `/places/...` is never read as a listing id.
estateRouter.use(createPlacesRouter(new PlacesService(new PlacesRepository(database)), rareReadCache));
const savedSearches = new SavedSearchesService(
  new SavedSearchesRepository(database),
  (filters) => estateRepository.searchPublished(filters),
  notificationsService,
  logger,
);
estateRouter.use(createSavedSearchesRouter(savedSearches, identityService));
// What buyers are looking for. The buyer's number comes from reveals, which owns reading phones.
const requirementPhones = new RevealsRepository(database);
const requirementsService = new RequirementsService(
  new RequirementsRepository(database),
  (userId) => requirementPhones.findPhone(userId),
  notificationsService,
  auditRepository,
);
estateRouter.use(createRequirementsRouter(requirementsService, identityService));
// Each on its own path: /v1/listings/admin/reports is the listings queue.
estateRouter.use(
  '/requirements',
  createSubjectReportsRouter(
    '/:code/reports',
    new SubjectReportsService('requirement', new RequirementReportsRepository(database, notificationsService), auditRepository),
    identityService,
  ),
);
estateRouter.use(
  '/requirement-responses',
  createSubjectReportsRouter(
    '/:code/reports',
    new SubjectReportsService('response', new ResponseReportsRepository(database), auditRepository),
    identityService,
  ),
);
// Same /v1/listings prefix: photos are part of a listing, not a module of their own.
estateRouter.use(
  createListingPhotosRouter(new ListingPhotosService(estateRepository, storage), identityService),
);
estateRouter.use(createListingVideoRouter(listingVideos, identityService));
estateRouter.use(
  createListingVideoRouter(listingVoiceOvers, identityService, { single: 'voice-over', files: 'voice-overs' }),
);
estateRouter.use(
  createListingDocumentsRouter(
    new ListingDocumentsService(
      new ListingDocumentsRepository(database),
      estateRepository,
      storage,
      auditRepository,
      notificationsService,
    ),
    identityService,
  ),
);
estateRouter.use(
  createListingReportsRouter(
    new ListingReportsService(
      new ListingReportsRepository(database),
      auditRepository,
      notificationsService,
      forgetListing,
    ),
    identityService,
  ),
);

const geoRepository = new GeoRepository(database);
// Money Cashfree took that no order could take: held for staff to refund.
const unappliedPaymentsService = new UnappliedPaymentsService(
  new UnappliedPaymentsRepository(database),
  notificationsService,
  logger,
);
const ordersRepository = new OrdersRepository(database);
const ordersService = new OrdersService(
  ordersRepository,
  geoRepository,
  notificationsService,
  logger,
  unappliedPaymentsService,
);
// Shared: delivery reads the hold period to stamp a release date, and the
// admin console reads and sets it. One source, so they cannot disagree.
const payoutsRepository = new PayoutsRepository(database);
const payoutsService = new PayoutsService(payoutsRepository);

const materialEnquiriesService = new MaterialEnquiriesService(ordersRepository, notificationsService);
const sellerService = new SellerService(
  new SellerRepository(database),
  storage,
  notificationsService,
  ordersService,
  payoutsService,
  materialEnquiriesService,
);
const supportService = new SupportService(new SupportRepository(database), notificationsService);
const premiumService = new PremiumService(new PremiumRepository(database));
const billingService = new BillingService(new BillingRepository(database), premiumService);

const catalogueService = new CatalogueService(new CatalogueRepository(database));


const refundsService = new RefundsService(
  new RefundsRepository(database),
  notificationsService,
  unappliedPaymentsService,
);
const ordersRouter = createOrdersRouter(
  ordersService,
  identityService,
  catalogueService,
  publicReadCache,
  rareReadCache,
  refundsService,
  billingService,
);
// Paid membership: /v1/membership.
ordersRouter.use('/membership', createBillingRouter(billingService, identityService));
// Google Play's subscription notifications (Pub/Sub push): /v1/payments/google-play/webhook.
ordersRouter.use(createPlayWebhookRouter(billingService));
// The App Store's subscription notifications: /v1/payments/apple/webhook.
ordersRouter.use(createAppleWebhookRouter(billingService));
// Sellers near the buyer, each seller's page, and enquiries to them.
ordersRouter.use(
  createMaterialsRouter(
    new ShopsService(ordersRepository),
    materialEnquiriesService,
    identityService,
    publicReadCache,
  ),
);
ordersRouter.use(
  '/catalogue',
  createSubjectReportsRouter(
    '/skus/:code/reports',
    new SubjectReportsService('material', new ProductReportsRepository(database), auditRepository),
    identityService,
  ),
);

// Product photos, and the admin's photo and details uploads.
ordersRouter.use(
  createBulkProductsRouter(
    catalogueService,
    new ProductPhotosService(new CatalogueRepository(database), storage),
    identityService,
    auditRepository,
  ),
);

const geoRouter = createGeoRouter(new GeoService(geoRepository), rareReadCache);

const servicesStore = new ServicesRepository(database);
const tradesService = new TradesService(new TradesRepository(database), notificationsService);
const tradesRouter = createTradesRouter(tradesService, identityService, publicReadCache);
tradesRouter.use(
  createSubjectReportsRouter(
    '/:code/reports',
    new SubjectReportsService('provider', new ProviderReportsRepository(database), auditRepository),
    identityService,
  ),
);

// Reveals checks blocks; blocks asks reveals and projects who is behind what
// the blocker saw. The closures run per request, after both exist.
const blocksService: BlocksService = new BlocksService(new BlocksRepository(database), {
  lead: (ref, blockerUserId) => revealsService.leadBuyer(blockerUserId, ref),
  listing: (ref) => revealsService.ownerOf('listing', ref),
  provider: (ref) => revealsService.ownerOf('provider', ref),
  project: (ref) => revealsService.ownerOf('project', ref),
  builder: (ref) => projectsService.builderOwner(ref),
  requirement: (ref, blockerUserId) => requirementsService.postAuthor(blockerUserId, ref),
  response: (ref, blockerUserId) => requirementsService.responder(blockerUserId, ref),
});
const revealsRepository = new RevealsRepository(database);
const revealsService: RevealsService = new RevealsService(
  revealsRepository,
  { listing: estateService, provider: tradesService, project: projectsService },
  notificationsService,
  blocksService,
  builderApplications,
  {
    // A paying member gets the member allowance; everyone else the free one.
    monthlyRevealAllowance: async (userId) =>
      (await billingService.isMember(userId))
        ? premiumService.memberMonthlyRevealAllowance()
        : premiumService.monthlyRevealAllowance(),
    // An owner with the owner plan gives their number free: it spends nothing of the asker's.
    ownerGivesFree: (ownerUserId) => billingService.isMember(ownerUserId, 'owner'),
  },
);

const revealsRouter = createRevealsRouter(revealsService, identityService);
revealsRouter.use(
  '/received',
  createSubjectReportsRouter(
    '/:code/reports',
    new SubjectReportsService('lead', leadReportsStore(revealsRepository, revealsService), auditRepository),
    identityService,
  ),
);

const projectsRouter = createProjectsRouter(projectsService, identityService, publicReadCache);
projectsRouter.use(
  createPageReportsRouter(
    new PageReportsService(new PageReportsRepository(database), auditRepository),
    identityService,
  ),
);

const server = createApp(
  logger,
  identityRouter,
  referralRouter,
  estateRouter,
  ordersRouter,
  geoRouter,
  tradesRouter,
  createObservabilityRouter(logger),
  createAdminRouter(
    new AdminRepository(database),
    identityService,
    auditRepository,
    geoRepository,
    premiumService,
    sellerService,
    supportService,
    catalogueService,
    payoutsService,
    refundsService,
    unappliedPaymentsService,
    new RevenueSheetsRepository(database),
    billingService,
  ),
  createPremiumRouter(premiumService, identityService),
  revealsRouter,
  createSellerRouter(sellerService, identityService),
  createSupportRouter(supportService, identityService),
  createDeliveryRouter(
    new DeliveryService(new DeliveryRepository(database), payoutsRepository, notificationsService),
    identityService,
  ),
  createAgentApplicationsRouter(
    new AgentApplicationsService(
      new AgentApplicationsRepository(database),
      storage,
      notificationsService,
    ),
    identityService,
    auditRepository,
  ),
  createServicesRouter(new ServicesService(servicesStore, notificationsService, auditRepository), identityService, servicesStore, storage, auditRepository),
  projectsRouter,
  createBlocksRouter(blocksService, identityService),
  createAdsRouter(
    new AdsService(new AdsRepository(database), storage, auditRepository),
    identityService,
    publicReadCache,
  ),
  createInboxRouter(new InboxRepository(database), new DevicesRepository(database), identityService),
  pingDatabase,
  identityService,
).listen(
  port,
  () => {
    logger.info({ port }, 'API listening');
  },
);

startRuntimeStats(logger, databasePool);

/**
 * A deploy sends SIGTERM, then SIGKILL once the 15 s drain in
 * .railway/railway.ts is up. Stop taking connections, let the requests in
 * flight finish, then close the pool and Redis. Kept under the drain so the
 * process exits on its own rather than being killed mid-request.
 */
const SHUTDOWN_GRACE_MS = 10_000;

process.once('SIGTERM', () => {
  logger.info('SIGTERM: finishing requests in flight');
  setTimeout(() => {
    logger.warn('requests still open at the end of the grace period; exiting');
    process.exit(1);
  }, SHUTDOWN_GRACE_MS).unref();
  server.close(() => {
    // A push sweep in progress finishes its rows before the pool closes.
    void Promise.allSettled([pushSweeper?.stop()])
      .then(() => Promise.allSettled([databasePool.end(), cacheStore?.quit()]))
      .then(() => process.exit(0));
  });
});

/**
 * Payments nobody reported, every ten minutes: an order left pending after its
 * buyer paid — browser gone, webhook lost — is looked up at Cashfree and
 * recorded. Production only, like the alerts below. Safe on every instance at
 * once: recording a payment is idempotent.
 */
if (process.env.NODE_ENV === 'production') {
  const reconcile = () =>
    ordersService
      .reconcilePendingPayments()
      .then(({ failures, ...result }) => {
        if (result.recorded > 0) logger.warn(result, 'payments recorded by reconciliation');
        for (const { error, id } of failures) {
          logger.error({ err: error, gatewayOrderId: id }, 'payment reconciliation failed for one order');
        }
      })
      .catch((error: unknown) => logger.error({ err: error }, 'payment reconciliation failed'));
  // Refunds Cashfree settled without its webhook reaching us. Settling is
  // idempotent too, so every instance may run it.
  const reconcileRefunds = () =>
    refundsService
      .reconcilePendingRefunds()
      .then(({ failures, ...result }) => {
        if (result.settled > 0) logger.warn(result, 'refunds settled by reconciliation');
        for (const { error, id } of failures) {
          logger.error({ err: error, refundId: id }, 'refund reconciliation failed for one refund');
        }
      })
      .catch((error: unknown) => logger.error({ err: error }, 'refund reconciliation failed'));
  // The same for refunds of payments no order could take.
  const reconcileUnappliedRefunds = () =>
    unappliedPaymentsService
      .reconcileRefunds()
      .then(({ failures, ...result }) => {
        if (result.settled > 0) logger.warn(result, 'unapplied-payment refunds settled by reconciliation');
        for (const { error, id } of failures) {
          logger.error({ err: error, refundId: id }, 'unapplied-payment refund reconciliation failed for one refund');
        }
      })
      .catch((error: unknown) => logger.error({ err: error }, 'unapplied-payment refund reconciliation failed'));
  // Memberships whose webhook never reached us.
  const reconcileMemberships = () =>
    billingService
      .reconcile()
      .then(({ failures }) => {
        for (const { error, id } of failures) {
          logger.error({ err: error, gatewaySubscriptionId: id }, 'membership reconciliation failed for one subscription');
        }
      })
      .catch((error: unknown) => logger.error({ err: error }, 'membership reconciliation failed'));
  setInterval(() => {
    void reconcileMemberships();
    void reconcile();
    void reconcileRefunds();
    void reconcileUnappliedRefunds();
  }, 10 * 60 * 1000).unref();
}

/**
 * Unpaid orders, daily: one left unpaid for days is cancelled, after Cashfree
 * is asked whether it was paid after all. Production only, like the jobs
 * around it. Safe on every instance at once: each cancel is compare-and-set.
 */
if (process.env.NODE_ENV === 'production') {
  const expireUnpaid = () =>
    ordersService
      .expireUnpaidOrders()
      .then(({ failures, ...result }) => {
        logger.info(result, 'unpaid orders expired');
        for (const { error, id } of failures) {
          logger.error({ err: error, orderCode: id }, 'unpaid order expiry failed for one order');
        }
      })
      .catch((error: unknown) => logger.error({ err: error }, 'unpaid order expiry failed'));
  setTimeout(expireUnpaid, 5 * 60 * 1000).unref();
  setInterval(expireUnpaid, 24 * 60 * 60 * 1000).unref();
}

/**
 * Listing expiry, daily: a live listing nobody confirms is reminded on day 53
 * and leaves search on day 60. Production only, so a laptop never messages
 * real owners. Safe on every instance at once: each step is claimed with a
 * conditional update before its notice is recorded.
 */
if (process.env.NODE_ENV === 'production') {
  const expireListings = () =>
    estateService
      .expireStaleListings()
      .then(({ failures, ...result }) => {
        logger.info(result, 'stale listings reminded and expired');
        for (const { error, id } of failures) {
          logger.error({ err: error, listingCode: id }, 'listing expiry failed for one listing');
        }
      })
      .catch((error: unknown) => logger.error({ err: error }, 'listing expiry failed'));
  setTimeout(expireListings, 10 * 60 * 1000).unref();
  setInterval(expireListings, 24 * 60 * 60 * 1000).unref();
}

/**
 * Saved-search alerts, hourly. Production only: a local API must never
 * message real buyers from a laptop, whatever database it was pointed at.
 * Several API instances may run it at once; each search is claimed in the
 * database before its alert goes out, so nobody is told twice.
 */
if (process.env.NODE_ENV === 'production') {
  const HOUR_MS = 60 * 60 * 1000;
  const runAlerts = () =>
    savedSearches
      .runAlerts()
      .then((result) => logger.info(result, 'saved-search alerts run'))
      .catch((error: unknown) => logger.error({ err: error }, 'saved-search alerts failed'));
  setTimeout(runAlerts, 2 * 60 * 1000).unref();
  setInterval(runAlerts, HOUR_MS).unref();
}

/**
 * Expired sessions, sign-in codes and stale attempt counters, daily. They hold
 * IP addresses and phone numbers that are no use once expired. Production only,
 * like the jobs above; deleting is idempotent, so every instance may run it.
 */
if (process.env.NODE_ENV === 'production') {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const purge = () =>
    identityRepository
      .purgeExpiredSignIns()
      .then((result) => logger.info(result, 'expired sign-in data purged'))
      .catch((error: unknown) => logger.error({ err: error }, 'sign-in purge failed'));
  setTimeout(purge, 5 * 60 * 1000).unref();
  setInterval(purge, DAY_MS).unref();
}

/**
 * Abandoned video and voice-over uploads, hourly: a pending upload untouched
 * for a day is deleted with its pieces, so half-sent files never pile up in
 * storage. Production only, like the jobs above; deleting is idempotent, so
 * every instance may run it.
 */
if (process.env.NODE_ENV === 'production') {
  const sweepUploads = () =>
    sweepAbandonedUploads(estateRepository, storage)
      .then(({ failures, ...result }) => {
        logger.info(result, 'abandoned uploads swept');
        for (const { error, id } of failures) {
          logger.error({ err: error, uploadId: id }, 'abandoned upload sweep failed for one upload');
        }
      })
      .catch((error: unknown) => logger.error({ err: error }, 'abandoned upload sweep failed'));
  setTimeout(sweepUploads, 15 * 60 * 1000).unref();
  setInterval(sweepUploads, 60 * 60 * 1000).unref();
}

/**
 * Files whose row is gone (files.file_deletions), hourly: each is deleted from
 * storage and then forgotten. One still there a day later is an error for
 * somebody to look at: it may be a person's identity paper.
 */
if (process.env.NODE_ENV === 'production') {
  const OVERDUE_MS = 24 * 60 * 60 * 1000;
  const sweepDeletions = oneAtATime(() =>
    sweepFileDeletions(database, storage)
      .then(({ removed, failures }) => {
        logger.info({ removed, failed: failures.length }, 'queued files deleted');
        for (const { error, storageKey, queuedAt } of failures) {
          const level = Date.now() - queuedAt.getTime() > OVERDUE_MS ? 'error' : 'warn';
          logger[level]({ err: error, storageKey, queuedAt }, 'queued file still in storage');
        }
      })
      .catch((error: unknown) => logger.error({ err: error }, 'queued file deletion failed')),
  );
  setTimeout(sweepDeletions, 20 * 60 * 1000).unref();
  setInterval(sweepDeletions, 60 * 60 * 1000).unref();
}

/**
 * Pushes, every fifteen seconds: what the inbox holds goes to the account's
 * phones through Expo. Production only, so a laptop never pushes to a real
 * phone. Safe on every instance at once: rows are claimed with SKIP LOCKED.
 */
const pushService = new PushService(new PushRepository(database), (messages) => sendPushes(messages), logger);
const pushSweeper = startPushSweeper({
  isProduction: process.env.NODE_ENV === 'production',
  sweep: () => pushService.sweep(),
  logger,
});
