import { render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Listing, ListingSearchResult, OwnedListing, PublicListing } from '@buybuild/contracts/types';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import { EMPTY_DRAFT, POST_STEPS, toFields, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { PublicListingDetail } from '../features/properties/components/PublicListingDetail';
import { saveDraft } from '../features/properties/post-draft-storage';
import { PropertySearchPage } from '../features/properties/routes/PropertySearchPage';
import * as geoApi from '../shared/api/geo.api';
import * as listingsApi from '../shared/api/listings.api';
import * as notificationsApi from '../shared/api/notifications.api';
import * as search from '../shared/api/listings-search.api';
import * as revealsApi from '../shared/api/reveals.api';
import * as shortlistApi from '../shared/api/shortlist.api';
import { COMPARE, writeList } from '../shared/lib/browser-lists';
import { clearSession } from '../shared/stores/session.store';
import { appRoutes } from './appRouter';
import { signInAsBuyer } from './sessionTestUtils';
import '../styles/global.css';
import '../styles/marketplace.css';

vi.mock('../shared/api/google-maps.api', () => ({
  isMapPickerAvailable: () => false,
  loadGoogleMaps: () => new Promise(() => {}),
  staticMapUrl: () => '',
}));

/**
 * axe on the main property routes with data in them, so the cards, facts,
 * forms and tables are what is checked rather than an error state. Colour
 * contrast needs a real browser (jsdom has no layout). Only the page's own
 * <main> or detail container is checked: the signed-in header's account button
 * is existing and not part of these screens (as in requirements-accessibility).
 */
const BASE: PublicListing = {
  id: 'id-1',
  listingCode: 'PROP-2026-000001',
  title: '2 BHK flat in Unkal',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Unkal',
  city: 'Hubballi',
  state: 'Karnataka',
  bedrooms: 2,
  bathrooms: 2,
  builtUpAreaSqft: 1260,
  carpetAreaSqft: 980,
  salePricePaise: 95_00_000_00,
  amenities: ['power_backup', 'lift'],
  isVerified: true,
  isAvailable: true,
  publishedAt: '2026-10-01T00:00:00.000Z',
  listedBy: 'owner',
  coverImageUrl: null,
};

const KINDS: ReadonlyArray<readonly [string, PublicListing]> = [
  ['home for sale', BASE],
  ['home to rent', { ...BASE, purpose: 'rent', salePricePaise: null, monthlyRentPaise: 18_000_00, securityDepositPaise: 90_000_00, furnishing: 'semi_furnished', petsAllowed: false }],
  ['office', { ...BASE, propertyType: 'commercial_office', purpose: 'rent', salePricePaise: null, monthlyRentPaise: 60_000_00, bedrooms: null, bathrooms: null, listedBy: 'agent' }],
  ['plot', { ...BASE, propertyType: 'plot', bedrooms: null, bathrooms: null, builtUpAreaSqft: null, carpetAreaSqft: null, plotAreaSqft: 2400, amenities: [] }],
  ['PG', { ...BASE, propertyType: 'pg', purpose: 'rent', salePricePaise: null, monthlyRentPaise: 7_500_00, pgName: 'Sunrise Living', pgFor: 'women', meals: ['breakfast'], bedrooms: null }],
];

const DRAFT: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner',
  purpose: 'rent',
  propertyType: 'apartment',
  pincode: '580029',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  price: '15000',
  deposit: '45000',
  bedrooms: '2',
  area: '1050',
  title: '2 BHK flat for rent in Vidyanagar',
  description: 'Light, quiet, close to the bus stop.',
};

function owned(draft: OwnerListingDraft): OwnedListing {
  const sent = toListingRequest(toFields(draft));
  const { relationship, unitNoPrivate, exactAddressPrivate, noBrokerResponses, isExclusive, shownBy, secondaryPhone, ...shown } = sent;
  return {
    listing: { ...shown, id: 'l-1', listingCode: 'PROP-2026-000001', isVerified: false, isAvailable: true, publishedAt: '2026-08-17T12:00:00.000Z' } as PublicListing,
    status: 'published',
    relationship,
    unitNoPrivate,
    exactAddressPrivate,
    noBrokerResponses,
    isExclusive,
    shownBy,
    secondaryPhone,
  };
}

function violationsText(violations: axe.Result[]): string {
  return violations
    .map((v) => `${v.id} (${v.impact}): ${v.help}\n${v.nodes.map((n) => `  ${n.target.join(' ')}`).join('\n')}`)
    .join('\n');
}

async function expectNoViolations(root: Element) {
  const { violations } = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
  expect(violations, violationsText(violations)).toEqual([]);
}

const renderRoute = (path: string) =>
  render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: [path] })} />);

beforeEach(() => {
  clearSession();
  window.localStorage.clear();
  URL.createObjectURL = vi.fn((file: Blob) => `blob:${(file as File).name}`);
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(search, 'searchListings').mockResolvedValue({ items: [BASE, { ...BASE, id: 'id-2', listingCode: 'PROP-2026-000002', title: '3 BHK villa in Keshwapur' }], total: 2 });
  vi.spyOn(search, 'fetchPublicListing').mockImplementation(async (code) => (code === BASE.listingCode ? BASE : null));
  vi.spyOn(shortlistApi, 'fetchShortlist').mockResolvedValue({ items: [] });
  vi.spyOn(geoApi, 'lookupPincode').mockResolvedValue({ pincode: '580029', district: 'Dharwad', state: 'Karnataka', isDeliverable: true, localities: ['Vidyanagar'] });
});
afterEach(() => {
  vi.restoreAllMocks();
  clearSession();
});

describe('property routes with data (axe)', () => {
  it.each(['/properties', '/properties/search?city=Hubballi', '/properties/search?city=Hubballi&view=grid'])(
    '%s lists its results with no violations',
    async (path) => {
      renderRoute(path);
      await screen.findAllByRole('heading', { level: 3 });
      await expectNoViolations(screen.getByRole('main'));
    },
  );

  // The browser's own searches, after a filter changes: the page without the loader's first results.
  it.each<[string, string, () => Promise<ListingSearchResult>]>([
    ['loading', 'Loading listings…', () => new Promise(() => {})],
    ['empty', 'No properties match this search yet.', () => Promise.resolve({ items: [], total: 0 })],
    ['error', 'Search is down.', () => Promise.reject(new Error('Search is down.'))],
  ])('the search page has no violations in its %s state', async (_state, text, answer) => {
    vi.spyOn(search, 'searchListings').mockImplementation(answer);
    const { container } = render(
      <MemoryRouter initialEntries={['/properties/search?city=Hubballi']}>
        <PropertySearchPage />
      </MemoryRouter>,
    );
    await screen.findByText(text);
    await expectNoViolations(container);
  });

  it('/properties/compare has no violations with two listings in the table', async () => {
    writeList(COMPARE.key, [BASE.listingCode]);
    renderRoute('/properties/compare');
    await screen.findByRole('region', { name: 'Comparison table' });
    await expectNoViolations(screen.getByRole('main'));
  });

  it.each(KINDS)('the %s detail page has no violations', async (_kind, listing) => {
    const { container } = render(
      <MemoryRouter>
        <PublicListingDetail listing={listing} />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { level: 1 });
    await expectNoViolations(container);
  });

  it('a closed listing page has no violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <PublicListingDetail listing={{ ...BASE, isAvailable: false }} />
      </MemoryRouter>,
    );
    await screen.findByRole('status');
    await expectNoViolations(container);
  });
});

describe('the post form, step by step (axe)', () => {
  beforeEach(() => {
    signInAsBuyer();
    saveDraft({ ...DRAFT, isOwner: true });
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([]);
    vi.spyOn(listingsApi, 'fetchListingVideo').mockResolvedValue(null);
  });

  it.each(POST_STEPS)('/properties/post, the %s step, has no violations', async (step) => {
    renderRoute(step === 'basics' ? '/properties/post' : `/properties/post?step=${step}`);
    await screen.findByRole('heading', { level: 1 });
    await screen.findByRole('button', { name: step === 'review' ? 'Post listing' : 'Continue' });
    await expectNoViolations(screen.getByRole('main'));
  });
});

describe('the edit page, step by step (axe)', () => {
  beforeEach(() => {
    signInAsBuyer();
    vi.spyOn(listingsApi, 'fetchOwnListing').mockResolvedValue(owned(DRAFT));
    vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([]);
    vi.spyOn(listingsApi, 'fetchListingVideo').mockResolvedValue(null);
    vi.spyOn(listingsApi, 'fetchMyListingDocuments').mockResolvedValue([]);
  });

  it.each(POST_STEPS)('/properties/edit/l-1, the %s step, has no violations', async (step) => {
    renderRoute(`/properties/edit/l-1?step=${step}`);
    await screen.findByRole('heading', { level: 1 });
    await screen.findByRole('button', { name: step === 'review' ? 'Save and finish' : 'Continue' });
    await expectNoViolations(screen.getByRole('main'));
  });
});

describe('my listings (axe)', () => {
  it('/account/listings has no violations with listings in it', async () => {
    signInAsBuyer();
    const live = { id: 'l1', listingCode: 'PROP-1', title: '2 BHK in Vidyanagar', status: 'published', isVerified: false, purpose: 'rent', localityPublic: 'Vidyanagar', city: 'Hubballi', createdAt: '2026-10-30T00:00:00.000Z' } as Listing;
    const mine = [live, { ...live, id: 'l2', listingCode: 'PROP-2', title: 'Sold flat', status: 'unavailable' }];
    vi.spyOn(listingsApi, 'fetchMyListings').mockResolvedValue(mine);
    vi.spyOn(listingsApi, 'fetchMyListingsPage').mockResolvedValue({ items: mine, total: mine.length });
    vi.spyOn(revealsApi, 'fetchReceivedRevealCounts').mockResolvedValue({ 'PROP-1': 3 });
    renderRoute('/account/listings');
    await screen.findByText('2 BHK in Vidyanagar');
    await expectNoViolations(screen.getByRole('main'));
  });
});

describe('the notifications inbox (axe)', () => {
  it('/account/notifications has no violations with read and unread notifications', async () => {
    signInAsBuyer();
    const unread = {
      id: '00000000-0000-4000-8000-000000000001',
      kind: 'listing_expiry_reminder',
      title: 'Your listing expires in 7 days',
      body: '2 BHK in Vidyanagar comes down soon unless you keep it live.',
      link: '/sell/listed',
      createdAt: '2026-12-17T09:30:00.000Z',
      readAt: null,
    };
    const read = { ...unread, id: '00000000-0000-4000-8000-000000000002', title: 'A photo was removed', link: null, readAt: unread.createdAt };
    vi.spyOn(notificationsApi, 'fetchNotifications').mockResolvedValue({ items: [unread, read], page: 1, limit: 20, hasMore: true, unreadCount: 1 });
    renderRoute('/account/notifications');
    await screen.findByText('A photo was removed');
    await expectNoViolations(screen.getByRole('main'));
  });
});
