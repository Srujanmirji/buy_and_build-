import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { buildApp, PHONES, PRIVATE, seed, type Person } from '../../test-support/whole-app.js';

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
    ['/live', null, 'ok'],
    ['/health', null, 'ok'],
    ['/health/recent', null, 'ok'],

    // Listings and everything hung off them.
    ['/v1/listings/search?city=Hubballi', null, L],
    [`/v1/listings/public/${L}`, null, L],
    [`/v1/listings/public/${L}/similar`, null, 'PROP-2026-000902'],
    // Only a paused listing has a stub: title and place, never a number.
    ['/v1/listings/public/PROP-2026-000906/unavailable', null, 'PROP-2026-000906'],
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
    ['/v1/listings/requirements/admin/reports', 'admin', 'SHAREPHONE-7Q'],
    ['/v1/listings/requirement-responses/admin/reports', 'admin', 'RESPONSE-7Q'],
    ['/v1/contact-reveals/received/admin/reports', 'admin', 'LEAD-7Q'],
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
    // A buyer who answered a responder chose to give them their number.
    ['/v1/listings/requirements/answers', 'owner', 'ANSWER-7Q', ['inApp']],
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
    ['/v1/catalogue/facets?pincode=580021', null, 'categories'],
    ['/v1/catalogue/sitemap', null, 'SKU-7Q'],
    ['/v1/catalogue/categories', null],
    ['/v1/catalogue/sellers?pincode=580021', null, 'Audit Traders'],
    [`/v1/catalogue/sellers/${ids.sellerId}?pincode=580021`, null, 'Audit Traders'],
    ['/v1/catalogue/skus/SKU-7Q/sellers?pincode=580021', null, 'Audit Traders'],
    // A product's options for the pickers: catalogue data only.
    ['/v1/catalogue/skus/SKU-7Q/options', null, 'group'],
    ['/v1/catalogue/admin/reports', 'admin', 'SKU-7Q'],
    ['/v1/catalogue/sellers/admin/reports', 'admin', 'Audit Traders'],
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
    ['/v1/seller/shelves', 'stranger', '"slug"'],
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
    ['/v1/membership/', 'owner'],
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
    // Staff only: a member's phone beside their membership, as the Users tab shows it.
    ['/v1/admin/memberships', 'admin'],
    ['/v1/admin/support-tickets', 'admin', 'TKT-7Q'],
    ['/v1/support/tickets', 'buyer', 'TKT-7Q'],
    // Whether ordering is open, shown before sign-in: a yes or no and nothing else.
    ['/v1/materials/ordering', null],
    ['/v1/materials/enquiries', 'buyer', 'MATERIAL-7Q'],
    ['/v1/admin/seller-applications', 'admin', 'SELW-7Q'],
    [`/v1/admin/seller-applications/${ids.sellerApplicationId}/documents`, 'admin', 'seller.pdf'],
    [`/v1/admin/seller-applications/documents/${ids.sellerDocumentId}/file`, 'admin', FILE],
    ['/v1/admin/categories', 'admin'],
    ['/v1/admin/subcategories', 'admin'],
    ['/v1/admin/subcategory-suggestions', 'admin'],
    ['/v1/admin/payouts/settings', 'admin'],
    ['/v1/admin/payouts/balances', 'admin'],
    ['/v1/admin/payouts/due', 'admin'],
    ['/v1/admin/payouts/history', 'admin'],
    ['/v1/admin/brands', 'admin'],
    ['/v1/admin/products', 'admin', 'SKU-7Q'],
    ['/v1/admin/products/details', 'admin', 'SKU-7Q'],
    [`/v1/catalogue/photos/${ids.productPhotoId}`, null, FILE],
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
    ['/v1/admin/ordering', 'admin'],
    ['/v1/admin/revenue-sheets', 'admin'],
    ['/v1/admin/revenue-sheets/export.csv', 'admin'],
  ];
}

/** Routes a signed-in stranger is answered on by design, and what they get. Still swept above. */
const OWN = 'answers about the caller only';
const OPEN_TO_SIGNED_IN: Record<string, string> = {
  '/v1/listings/shortlist': OWN,
  '/v1/listings/': OWN,
  '/v1/listings/requirements/mine': OWN,
  '/v1/listings/requirements/answers': OWN,
  '/v1/listings/saved-searches': OWN,
  '/v1/projects/mine': OWN,
  '/v1/providers/mine': OWN,
  '/v1/providers/me/interests': OWN,
  '/v1/services/workspace': OWN,
  '/v1/orders': OWN,
  '/v1/seller/applications/mine': OWN,
  '/v1/seller/applications/documents': OWN,
  // The catalogue for an applicant: products only, no seller's price or number.
  '/v1/seller/applications/products': 'the catalogue, with nothing of anybody’s own on it',
  '/v1/seller/shelves': 'category names and how many products each holds',
  '/v1/auth/verification': OWN,
  '/v1/support/tickets': OWN,
  '/v1/materials/enquiries': OWN,
  '/v1/auth/me': OWN,
  '/v1/auth/me/deletion': OWN,
  '/v1/notifications/': OWN,
  '/v1/blocks/': OWN,
  '/v1/membership/': OWN,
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
  assert.deepEqual(
    await routers(join(dirname(here), '../../test-support/whole-app.ts')),
    await routers(join(dirname(here), '../../main.ts')),
  );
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
