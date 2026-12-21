import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { appRoutes } from './appRouter';
import { signInAsAdmin } from './sessionTestUtils';
import {
  fetchAdminOverview,
  fetchAuditLog,
  fetchDeliveryAreas,
  fetchAgentApplications,
  fetchApprovedAgents,
  fetchSellerApplications,
  setDeliveryArea,
} from '../features/admin/admin.api';

// The moderation queue reads from the API now, so this route needs the client
// stubbed — in jsdom there is no server to answer it.
// These tests cover the cart and checkout, which are switched off while
// materials take enquiries (shared/lib/materials-ordering.ts). They run with
// ordering on, as it will be when delivery comes back.
vi.mock('../shared/lib/materials-ordering', () => ({ MATERIALS_ORDERING: true }));

vi.mock('../shared/api/orders.api', async () => {
  const { facetsFrom, pagedFrom } = await import('./catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return {
    fetchCatalogue,
    fetchCataloguePage: pagedFrom(fetchCatalogue),
    fetchCatalogueFacets: facetsFrom(fetchCatalogue),
  };
});

const sku = (skuCode: string, name: string, pricePaise: number) => ({
  id: `uuid-${skuCode}`, offerId: `offer-${skuCode}`, skuCode, name,
  category: 'cement' as const, categoryName: 'Cement & binders', brand: 'UltraTech', brandName: 'UltraTech',
  specification: '50kg bag', pricePaise, mrpPaise: pricePaise + 4000, unit: 'bag',
  gstRateBp: 2800, inStock: true, minOrderQty: 5, imageUrl: null, badge: null,
  deliveryTime: null, isQrVerified: true, ratingCount: 10, averageRating: 4.8,
});

const CATALOGUE = [
  sku('mat-101', 'UltraTech Super Cement (OPC 53 Grade)', 38000),
  sku('mat-102', 'ACC Gold Water Shield Cement (50kg)', 41000),
  sku('mat-104', 'CenturyPly Club Prime BWP Plywood (19mm)', 125000),
];

// Auto-mocked: every export becomes a vi.fn(). Listing them by hand meant a
// new export silently arrived as `undefined` and crashed the component.
vi.mock('../features/admin/admin.api');

vi.mock('../features/services/providers-search.api', () => ({ searchProviders: vi.fn() }));

const LIVE_PROVIDER = {
  id: 'provider-1', listingCode: 'srv-live-1', businessName: 'A real posted provider',
  category: 'electricians' as const, about: '', locality: 'Keshwapur', city: 'Hubballi',
  pincode: '580023', experienceYears: 8, projectsCompleted: 40, ratingCount: 20,
  averageRating: 4.8, isVerified: true, publishedAt: '2026-08-17T12:00:00.000Z',
};

vi.mock('../shared/api/listings.api', () => ({
  fetchModerationQueue: vi.fn(),
  moderateListing: vi.fn(),
  // A listing page asks whether the viewer posted it.
  fetchMyListings: vi.fn().mockResolvedValue([]),
  // The editor and the review queue also load a listing's documents now.
  fetchMyListingDocuments: vi.fn().mockResolvedValue([]),
  fetchListingDocumentsForReview: vi.fn().mockResolvedValue([]),
  uploadListingDocument: vi.fn(),
  setListingVerification: vi.fn(),
  listingDocumentUrl: (id: string) => `/v1/listings/documents/${id}`,
}));

const PENDING_LISTING = {
  id: 'listing-1',
  listingCode: 'PROP-2026-000001',
  title: '3BHK Villa in Shirur Park',
  purpose: 'sale' as const,
  propertyType: 'villa',
  status: 'published',
  localityPublic: 'Shirur Park',
  city: 'Hubballi',
  state: 'Karnataka',
  pincode: '580021',
  salePricePaise: 9000000000,
  monthlyRentPaise: null,
  referralCode: null,
  reviewerFeedback: null,
  isVerified: false,
  createdAt: '2026-08-17T12:00:00.000Z',
  description: '',
  photos: [],
  video: null,
  videoUrl: null,
  voiceOver: null,
  hasContactDetails: false,
  details: {
    id: 'listing-1',
    listingCode: 'PROP-2026-000001',
    title: '3 BHK near Gokul Road',
    purpose: 'sale' as const,
    propertyType: 'apartment' as const,
    localityPublic: 'Gokul Road',
    city: 'Hubballi',
    state: 'Karnataka',
    isAvailable: true,
    isVerified: false,
    publishedAt: null,
  },
};

vi.mock('../shared/api/listings-search.api', () => ({
  searchListings: vi.fn(),
  fetchPublicListing: vi.fn(),
  recordListingView: vi.fn(async () => undefined),
  fetchSimilarListings: vi.fn(async () => []),
}));

const LIVE_LISTING = {
  id: 'listing-1', listingCode: 'PROP-2026-000001', title: 'A real posted listing',
  description: 'Posted through the app', purpose: 'sale' as const,
  propertyType: 'apartment' as const, localityPublic: 'Gokul Road', city: 'Hubballi',
  state: 'Karnataka', pincode: '580030', bedrooms: 3, bathrooms: 2, builtUpAreaSqft: 1450,
  salePricePaise: 7500000000, monthlyRentPaise: null, isVerified: true, isAvailable: true,
  coverImageUrl: null, publishedAt: '2026-08-17T12:00:00.000Z',
};

describe('Task 06 — Admin Portal & Detail Experiences', () => {
  beforeEach(async () => {
    // Call counts leak between tests otherwise, so an assertion about what
    // was called can pass on a neighbour's call.
    vi.clearAllMocks();
    // The overview's activity panel reads the audit log; without this it
    // would call an unconfigured auto-mock and get undefined back.
    vi.mocked(fetchAuditLog).mockResolvedValue([]);
    vi.mocked(fetchSellerApplications).mockResolvedValue([]);
    vi.mocked(fetchAgentApplications).mockResolvedValue([]);
    vi.mocked(fetchApprovedAgents).mockResolvedValue([]);
    // The review queue loads each listing's documents.
    const listingsApi = await import('../shared/api/listings.api');
    vi.mocked(listingsApi.fetchListingDocumentsForReview).mockResolvedValue([]);
    vi.mocked(listingsApi.fetchMyListingDocuments).mockResolvedValue([]);
    // Every /admin render loads the overview. Tests that do not care about its
    // figures used to inherit them from whichever test ran before.
    vi.mocked(fetchAdminOverview).mockResolvedValue({
      userCount: 0,
      publishedListings: 0,
      awaitingReview: 0,
      providerCount: 0,
      orderCount: 0,
      revenuePaise: 0,
      agentCount: 0,
      outstandingCommissionPoints: 0,
      pendingKycCount: 0,
    });
    localStorage.clear();
    // /admin is behind RequireAuth role="admin"; without a session the guard
    // correctly redirects and none of these assertions can run.
    signInAsAdmin();
  });

  it('renders /admin overview from the figures the server counted', async () => {
    // This used to assert on "₹48,500" — a number the component had hard-coded,
    // with an sr-only span underneath so this test would find it. It now
    // asserts that what the server counted is what appears.
    const { fetchAdminOverview } = await import('../features/admin/admin.api');
    vi.mocked(fetchAdminOverview).mockResolvedValue({
      userCount: 9,
      publishedListings: 8,
      awaitingReview: 1,
      providerCount: 4,
      orderCount: 2,
      revenuePaise: 1760800,
      agentCount: 1,
      outstandingCommissionPoints: 3600,
      pendingKycCount: 0,
    });

    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/admin'],
    });

    render(<RouterProvider router={memoryRouter} />);

    expect(await screen.findByTestId('admin-page')).toBeInTheDocument();
    expect(await screen.findByTestId('admin-kpis')).toBeInTheDocument();
    expect(await screen.findByText('₹17,608')).toBeInTheDocument();
    expect(screen.getByText('1 awaiting review')).toBeInTheDocument();
    // One listing waiting shows a badge; nothing waiting shows none, rather
    // than the permanent "84" and "12" these used to display.
    expect(screen.getByTestId('admin-page').textContent).not.toMatch(/\b84\b|\b12\b/);
  });

  it('switches tabs on /admin route and moderates a listing through the API', async () => {
    const { fetchModerationQueue, moderateListing } = await import(
      '../shared/api/listings.api'
    );
    vi.mocked(fetchModerationQueue).mockResolvedValue([PENDING_LISTING]);
    vi.mocked(moderateListing).mockResolvedValue({
      listing: { ...PENDING_LISTING, status: 'published' },
      award: { paid: false, points: null, agentCode: null, reason: 'no_referral_code' },
    });

    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/admin?tab=moderation'],
    });

    render(<RouterProvider router={memoryRouter} />);
    expect(await screen.findByTestId('listing-moderation-queue')).toBeInTheDocument();
    expect(await screen.findByText('3BHK Villa in Shirur Park')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Keep & pay/i }));

    // Removed from the queue only after the server confirms it.
    await waitFor(() =>
      expect(screen.queryByText('3BHK Villa in Shirur Park')).not.toBeInTheDocument(),
    );
    expect(vi.mocked(moderateListing)).toHaveBeenCalledWith('listing-1', {
      decision: 'approve',
      reviewerFeedback: undefined,
    });
  });

  it('renders agent applications from the server, showing Aadhaar and PAN masked', async () => {
    // This asserted on "Siddharth Deshpande" and "XXXX-XXXX-4829" — a
    // fabricated applicant the component had hard-coded, with sr-only spans so
    // the test would find them.
    const admin = await import('../features/admin/admin.api');
    vi.mocked(admin.fetchAgentApplications).mockResolvedValue([
      {
        id: 'app-1',
        referenceNumber: 'BNB-AGENT-2026-000001',
        agentType: 'independent_agent',
        status: 'submitted',
        primaryCity: 'Hubballi',
        aadhaarLast4: '0123',
        panLast4: '234F',
        displayName: 'Deshpande Realty',
        applicantName: 'Siddharth Deshpande',
        applicantPhone: '+919845012345',
        submittedAt: '2026-08-18T10:00:00.000Z',
      },
    ]);
    vi.mocked(admin.fetchAgentApplicationDocuments).mockResolvedValue([]);

    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/admin?tab=kyc'],
    });

    render(<RouterProvider router={memoryRouter} />);

    expect(await screen.findByTestId('seller-kyc-queue')).toBeInTheDocument();
    expect(await screen.findByText('Deshpande Realty')).toBeInTheDocument();
    // Only the last four. The full numbers never leave the server.
    expect(screen.getByText(/Aadhaar ending 0123 · PAN ending 234F/)).toBeInTheDocument();
    expect(screen.queryByText(/[A-Z]{5}[0-9]{4}[A-Z]/)).not.toBeInTheDocument();
    expect(within(screen.getByTestId('agent-applications')).getByRole('button', { name: 'Approve' })).toBeInTheDocument();
  });

  it('?tab=deliveries opens the Deliveries list from the nav', async () => {
    const admin = await import('../features/admin/admin.api');
    vi.mocked(admin.fetchAdminDeliveries).mockResolvedValue({ items: [], hasMore: false });

    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/admin?tab=deliveries'],
    });
    render(<RouterProvider router={memoryRouter} />);

    expect(await screen.findByTestId('deliveries')).toBeInTheDocument();
    expect(await screen.findByText('No paid order is waiting for delivery.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Deliveries/ }).length).toBeGreaterThan(0);
  });

  it("another tab's page does not carry into Deliveries", async () => {
    const admin = await import('../features/admin/admin.api');
    vi.mocked(admin.fetchAdminDeliveries).mockResolvedValue({ items: [], hasMore: false });
    vi.mocked(admin.fetchAdminListings).mockResolvedValue({ items: [], hasMore: false });

    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/admin?tab=listings&offset=50'],
    });
    render(<RouterProvider router={memoryRouter} />);
    await screen.findByTestId('listing-search');
    fireEvent.click(screen.getAllByRole('button', { name: /Deliveries/ })[0]!);

    expect(await screen.findByText('No paid order is waiting for delivery.')).toBeInTheDocument();
    expect(admin.fetchAdminDeliveries).toHaveBeenCalledWith({ view: 'open', offset: 0 });
    expect(memoryRouter.state.location.search).toBe('?tab=deliveries');
  });

  it('says the agent queue is empty rather than inventing a backlog', async () => {
    const admin = await import('../features/admin/admin.api');
    vi.mocked(admin.fetchAgentApplications).mockResolvedValue([]);

    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/admin?tab=kyc'],
    });

    render(<RouterProvider router={memoryRouter} />);

    expect(await screen.findByTestId('kyc-queue-empty')).toBeInTheDocument();
  });

  it('saves a delivery area through the API rather than into local state', async () => {
    // The screen this replaced added rows to React state, so a refresh lost
    // them, and its list was three Hyderabad neighbourhoods hard-coded into a
    // Hubballi business.
    vi.mocked(fetchDeliveryAreas).mockResolvedValue([]);
    vi.mocked(setDeliveryArea).mockResolvedValue({
      pincode: '580026',
      district: 'Dharwad',
      state: 'KARNATAKA',
      baseFeePaise: 9900,
      freeAbovePaise: null,
      isServiceable: true,
      updatedAt: '2026-08-22T05:00:00.000Z',
    });

    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/admin?tab=localities'],
    });

    render(<RouterProvider router={memoryRouter} />);
    expect(await screen.findByTestId('delivery-areas-view')).toBeInTheDocument();
    expect(await screen.findByTestId('delivery-areas-empty')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Pincode'), { target: { value: '580026' } });
    fireEvent.change(screen.getByLabelText('Delivery fee (₹)'), { target: { value: '99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save area' }));

    // Rupees in the field, paise on the wire — the server stores integer paise.
    await waitFor(() =>
      expect(vi.mocked(setDeliveryArea)).toHaveBeenCalledWith('580026', {
        baseFeePaise: 9900,
        freeAbovePaise: null,
        isServiceable: true,
      }),
    );
  });

  it('refuses a pincode that is not six digits before calling the server', async () => {
    vi.mocked(fetchDeliveryAreas).mockResolvedValue([]);

    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/admin?tab=localities'],
    });

    render(<RouterProvider router={memoryRouter} />);
    await screen.findByTestId('delivery-areas-view');

    fireEvent.change(screen.getByLabelText('Pincode'), { target: { value: '58' } });
    fireEvent.change(screen.getByLabelText('Delivery fee (₹)'), { target: { value: '99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save area' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('six-digit pincode');
    expect(vi.mocked(setDeliveryArea)).not.toHaveBeenCalled();
  });

  it('navigates from a material card to the product detail page', async () => {
    // A bare /materials is the storefront; the product grid is the listing view.
    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/materials?view=all'],
    });

    const { fetchCatalogue } = await import('../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue(CATALOGUE);

    render(<RouterProvider router={memoryRouter} />);
    // The grid is fetched now, so the link only exists once it lands.
    const itemTitle = (
      await screen.findAllByRole('link', { name: 'UltraTech Super Cement (OPC 53 Grade)' })
    )[0];
    fireEvent.click(itemTitle);

    expect(await screen.findByTestId('material-product-detail-page')).toBeInTheDocument();
    expect(memoryRouter.state.location.pathname).toBe('/materials/mat-101');
    expect(screen.getByText('Technical Specifications')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to Order' })).toBeInTheDocument();
  });

  it('puts the chosen quantity in the cart when Add to Order is pressed on a product page', async () => {
    const { fetchCatalogue } = await import('../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue(CATALOGUE);
    const { getCart } = await import('../shared/stores/cart.store');

    render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: ['/materials/mat-101'] })} />);
    await screen.findByTestId('material-product-detail-page');
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to Order' }));

    // The label alone used to change: checkout then opened on an empty cart.
    // One above the minimum order of 5 the page starts at.
    expect(getCart()).toEqual([
      expect.objectContaining({ sku: expect.objectContaining({ offerId: CATALOGUE[0]!.offerId }), quantity: 6 }),
    ]);
  });

  it('keeps the chosen quantity when the product page reloads its prices', async () => {
    // Moving pincode reloads the sellers and prices. The quantity used to
    // snap back to the minimum, so the buyer added fewer than they had chosen.
    const { fetchCatalogue } = await import('../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue(CATALOGUE);
    const { getCart } = await import('../shared/stores/cart.store');
    const { DEFAULT_PLACE, setStoredPlace } = await import('../shared/stores/location.store');

    render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: ['/materials/mat-101'] })} />);
    await screen.findByTestId('material-product-detail-page');
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));

    act(() => setStoredPlace({ ...DEFAULT_PLACE, pincode: '580030' }));
    await screen.findByRole('status');
    fireEvent.click(await screen.findByRole('button', { name: 'Add to Order' }));

    expect(getCart()).toEqual([expect.objectContaining({ quantity: 7 })]);
    act(() => setStoredPlace(DEFAULT_PLACE));
  });

  it('starts another product at its own minimum, not at the quantity chosen for this one', async () => {
    // A related product opens on the same page, which stays mounted; the
    // choice is remembered against the product it was made on.
    const { fetchCatalogue } = await import('../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue(CATALOGUE);
    const { getCart } = await import('../shared/stores/cart.store');

    render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: ['/materials/mat-101'] })} />);
    await screen.findByTestId('material-product-detail-page');
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));

    // The page's own reload (it sends the pincode; the route's loader does not)
    // is held until the page is seen switching, when the last product is still
    // on it and must not be one the buyer can order.
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    vi.mocked(fetchCatalogue).mockImplementation(async (...args: unknown[]) => {
      // pagedFrom hands this mock fetchCataloguePage's own query.
      if ((args[0] as { pincode?: string } | undefined)?.pincode) await held;
      return CATALOGUE;
    });
    const related = screen.getByRole('region', { name: 'You may also need' });
    fireEvent.click(within(related).getAllByRole('link', { name: /ACC Gold Water Shield Cement/ })[0]!);
    await waitFor(() => expect(screen.getByTestId('material-product-detail-page')).toHaveAttribute('inert'));
    release();
    await screen.findByRole('heading', { level: 1, name: /ACC Gold Water Shield Cement/ });
    fireEvent.click(screen.getByRole('button', { name: 'Add to Order' }));

    expect(getCart()).toEqual([
      expect.objectContaining({ sku: expect.objectContaining({ offerId: 'offer-mat-102' }), quantity: 5 }),
    ]);
  });

  it('raises the chosen quantity to a new cheapest seller\'s higher minimum', async () => {
    const { fetchCatalogue } = await import('../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue(CATALOGUE);
    const { getCart } = await import('../shared/stores/cart.store');
    const { DEFAULT_PLACE, setStoredPlace } = await import('../shared/stores/location.store');

    render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: ['/materials/mat-101'] })} />);
    await screen.findByTestId('material-product-detail-page');
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));

    // At the new pincode the cheapest seller sells no fewer than 10.
    vi.mocked(fetchCatalogue).mockResolvedValue([{ ...CATALOGUE[0]!, minOrderQty: 10 }, ...CATALOGUE.slice(1)]);
    act(() => setStoredPlace({ ...DEFAULT_PLACE, pincode: '580030' }));
    await screen.findByRole('status');
    fireEvent.click(await screen.findByRole('button', { name: 'Add to Order' }));

    expect(getCart()).toEqual([expect.objectContaining({ quantity: 10 })]);
  });

  it("shows only the catalogue's own record for a material, and each related product once", async () => {
    const withImage = (row: (typeof CATALOGUE)[number], imageUrl: string) => ({ ...row, imageUrl });
    const [cement, otherCement] = CATALOGUE;
    const { fetchCatalogue } = await import('../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([
      withImage(cement!, '/own-photo.jpg'),
      // Two sellers offer the same product: two rows, one product.
      withImage(otherCement!, '/other-photo.jpg'),
      { ...withImage(otherCement!, '/other-photo.jpg'), offerId: 'offer-mat-102-second-seller' },
    ]);

    const memoryRouter = createMemoryRouter(appRoutes, { initialEntries: ['/materials/mat-101'] });
    render(<RouterProvider router={memoryRouter} />);
    const page = await screen.findByTestId('material-product-detail-page');

    // Specifications come from the record, not a table typed in for one product.
    expect(within(page).queryByText('IS 12269:2013')).toBeNull();
    expect(within(page).getAllByText('50kg bag').length).toBeGreaterThan(0);
    // The gallery shows this product's photo, never another product's.
    const relatedSection = screen.getByRole('region', { name: 'You may also need' });
    const outsideRelated = [...page.querySelectorAll('img')].filter(
      (image) => !relatedSection.contains(image),
    );
    expect(outsideRelated.map((image) => image.getAttribute('src'))).toEqual(
      expect.arrayContaining(['/own-photo.jpg']),
    );
    expect(outsideRelated.every((image) => image.getAttribute('src') === '/own-photo.jpg')).toBe(true);
    expect(
      within(relatedSection).getAllByRole('link', { name: /ACC Gold Water Shield Cement/ }),
    ).toHaveLength(1);
  });

  it('navigates from a listing card to that listing\'s own detail page', async () => {
    // The card used to link to a hard-coded fixture slug. It now carries the
    // listing code, and the detail page looks that code up — the failure this
    // guards is every card on the marketplace redirecting back to the list.
    const { searchListings, fetchPublicListing } = await import(
      '../shared/api/listings-search.api'
    );
    vi.mocked(searchListings).mockResolvedValue({ items: [LIVE_LISTING], total: 1 });
    vi.mocked(fetchPublicListing).mockResolvedValue(LIVE_LISTING);

    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/properties'],
    });
    render(<RouterProvider router={memoryRouter} />);

    // The card's title is its link.
    const viewDetails = (await screen.findAllByRole('link', { name: 'A real posted listing' }))[0];
    fireEvent.click(viewDetails);

    expect(await screen.findByTestId('property-detail-page')).toBeInTheDocument();
    expect(memoryRouter.state.location.pathname).toBe('/properties/PROP-2026-000001');
    // The title is also the last breadcrumb; the page's own heading is the one that counts.
    expect(
      screen.getByRole('heading', { level: 1, name: 'A real posted listing' }),
    ).toBeInTheDocument();
  });

  it("opens that provider's own profile card, and its name still links to its page", async () => {
    // Was a modal populated from a fixture, so every card opened the same
    // person whichever you clicked. The card now shows the provider clicked.
    const { searchProviders } = await import('../features/services/providers-search.api');
    vi.mocked(searchProviders).mockResolvedValue({ items: [LIVE_PROVIDER], total: 1 });

    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/services?city=Dharwad'],
    });
    render(<RouterProvider router={memoryRouter} />);

    fireEvent.click(await screen.findByRole('button', { name: 'View profile' }));
    expect(
      await screen.findByRole('dialog', { name: 'A real posted provider' }),
    ).toBeInTheDocument();
    expect(memoryRouter.state.location.pathname).toBe('/services');

    fireEvent.click(screen.getAllByRole('link', { name: 'A real posted provider' })[0]!);
    // The profile route's loader runs before the address changes.
    await waitFor(() => expect(memoryRouter.state.location.pathname).toBe('/services/srv-live-1'));
  });
});
