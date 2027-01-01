import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CatalogueService } from './catalogue/catalogue.service.js';
import { parseDetailRows } from './catalogue/product-details.js';
import { parseNewProducts } from './catalogue/product-import.js';
import { ProjectsService } from './estate/projects/projects.service.js';
import { RequirementsService } from './estate/requirements/requirements.service.js';
import { IdentityService } from './identity/identity.service.js';
import { MaterialEnquiriesService } from './orders/material-enquiries.service.js';
import { AgentApplicationsService } from './referral/agent-applications.service.js';
import { RevealsService } from './reveals/reveals.service.js';
import { SellerService } from './seller/seller.service.js';
import { ProfessionalsService } from './trades/professionals/professionals.service.js';
import { TradesService } from './trades/trades.service.js';
import { ServicesService } from './trades/work/services.service.js';
import { SupportService } from './support/support.service.js';

/**
 * Every place a person's words are saved for others to read refuses blocked words. The
 * stand-in repository fails on anything not listed, so nothing is written before the check.
 */
const only = (known: object = {}) =>
  new Proxy(known, {
    get(target, key) {
      if (key in target) return Reflect.get(target, key);
      return () => {
        throw new Error(`reached ${String(key)} before the text was checked`);
      };
    },
  }) as never;

const BAD = 'what a chutiya';
const support = new SupportService(only());
const PRODUCT_ID = '11111111-1111-4111-8111-111111111111';

const requirements = new RequirementsService(
  only({ findOwned: async () => ({ status: 'open', intent: 'buy' }) }),
  async () => null,
);
const trades = new TradesService(only({ findOwnedByCode: async () => ({ category: 'plumbers' }) }));
const work = new ServicesService(only());
const professionals = new ProfessionalsService(only(), only());
const reveals = new RevealsService(only(), only(), undefined, only(), only(), only());
const enquiries = new MaterialEnquiriesService(only());
const seller = new SellerService(only({ findForUser: async () => null }), only());
const agents = new AgentApplicationsService(
  only({ findForUser: async () => ({ status: 'draft' }) }),
  only(),
);
const catalogue = new CatalogueService(only({ findBySkuCode: async () => null }));
const identity = new IdentityService(
  only({
    findUserBySessionToken: async () => ({ id: 'u', phone: '+919845000001', disabledAt: null }),
  }),
  async () => assert.fail('no code is checked here'),
);
const projects = new ProjectsService(
  only({ findBuilderByManager: async () => ({ id: 'b' }) }),
  only(),
  async () => true,
  undefined,
  only(),
);
const PROJECT = {
  name: 'Lodha Meridian',
  constructionStatus: 'upcoming' as const,
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
};
const viewer = { id: 'viewer', staffRoles: ['moderator' as const] };

const WRITES: Record<string, () => unknown> = {
  'account name at sign-up': () => identity.completeOnboarding('token', only({ fullName: BAD })),
  'account name edit': () => identity.updateProfile('token', { fullName: BAD }),
  'builder name': () => projects.saveMyBuilder('u', { name: BAD }),
  'builder description': () =>
    projects.saveMyBuilder('u', { name: 'Lodha Builders', description: BAD }),
  'project name': () => projects.create('u', { ...PROJECT, name: BAD }),
  'project description': () => projects.update('id', 'u', { ...PROJECT, description: BAD }),
  'project amenities': () => projects.update('id', 'u', { ...PROJECT, amenities: ['Lift', BAD] }),
  'requirement note': () =>
    requirements.create('u', {
      intent: 'buy',
      city: 'Hubballi',
      propertyTypes: [],
      contactPreference: 'share_phone',
      note: BAD,
    }),
  'requirement locality': () => requirements.update('u', 'id', { localities: [BAD] }),
  'requirement response': () => requirements.respond(viewer, 'id', { message: BAD }),
  'requirement answer': () => requirements.reply('u', 'id', 'response', { message: BAD }),
  'business listing': () =>
    trades.list(
      { businessName: BAD, category: 'plumbers', city: 'Hubballi', pincode: '580021' },
      'u',
    ),
  'business edit': () => trades.update('u', 'SRV-1', { about: BAD }),
  interest: () => trades.showInterest('SRV-1', { service: BAD }, 'u'),
  package: () => work.offering('u', only({ title: 'Tap repair', unit: 'visit', inclusions: BAD })),
  'package edit': () => work.updateOffering('u', 'id', { title: BAD }),
  'service request': () => work.request('u', only({ brief: BAD, address: 'Vidyanagar' })),
  'service quote': () =>
    work.quote('u', 'id', only({ scope: 'Fix the tap', exclusions: BAD, materials: 'Tap' })),
  'booking address': () => work.book('u', only({ address: BAD })),
  'job reason': () => work.action('u', 'id', { action: 'cancel', reason: BAD }),
  'service message': () => work.message('u', 'id', { providerId: 'p', body: BAD }),
  'service review': () => work.review('u', 'id', { rating: 1, body: BAD }),
  'expert profile': () =>
    professionals.saveProfile(
      'u',
      'id',
      only({ headline: 'Architect', credentials: '', specializations: [BAD], languages: [] }),
    ),
  portfolio: () =>
    professionals.addPortfolio(
      'u',
      'id',
      only({ title: 'House', description: BAD, city: 'Hubballi', category: 'Home' }),
    ),
  'job message': () => professionals.message('u', 'id', BAD),
  'consultation notes': () => professionals.book('u', only({ notes: BAD })),
  'provider enquiry name': () =>
    professionals.enquiry({ name: BAD, phone: '9845000001', email: 'a@example.test' }),
  'project enquiry': () =>
    reveals.enquire({ userId: 'u', subjectType: 'project', subjectCode: 'PRJ-1', message: BAD }),
  'material enquiry': () =>
    enquiries.send('u', { pincode: '580021', sellerIds: [PRODUCT_ID], message: BAD }),
  'material enquiry list': () =>
    enquiries.sendList('u', {
      pincode: '580021',
      sellerIds: [PRODUCT_ID],
      items: [{ skuCode: 'SKU-1' }],
      message: BAD,
    }),
  'seller application': () =>
    seller.submit(
      { selling: { selectedTypes: ['properties'] }, business: { businessName: BAD } },
      'u',
      'ref',
    ),
  'agent display name': () =>
    agents.submit(
      { details: { fullName: 'Asha Rao', displayName: BAD, primaryCity: 'Hubballi' } },
      'u',
    ),
  'support answer': () => support.respond({ id: 't', status: 'answered', note: BAD, adminUserId: 'a' }),
  'product name': () => catalogue.saveProduct({ skuCode: 'mat-1', name: BAD }),
  'product group name': () => catalogue.saveProductGroup({ name: BAD }),
  'product details sheet': () => parseDetailRows([{ skuCode: 'mat-1', description: BAD }]),
  'product specification': () =>
    parseDetailRows([{ skuCode: 'mat-1', specs: [{ label: 'Grade', value: BAD }] }]),
  'product features': () => parseDetailRows([{ skuCode: 'mat-1', features: [BAD] }]),
  'imported product': () =>
    parseNewProducts(
      [
        {
          skuCode: 'mat-1',
          name: BAD,
          brandName: 'JSW',
          unit: 'bag',
          category: 'cement',
          gstRateBp: 2800,
        },
      ],
      new Set(['cement']),
      new Map(),
    ),
};

for (const [what, write] of Object.entries(WRITES)) {
  test(`${what}: blocked words are refused`, async () => {
    await assert.rejects(async () => write(), { code: 'TEXT_NOT_ALLOWED' });
  });
}
