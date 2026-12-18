import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { appRoutes } from './appRouter';
import { signInAsBuyer } from './sessionTestUtils';

vi.mock('../shared/api/otp-auth.api', () => ({
  // Sign-in asks the server whether a code may be sent before sending one.
  // Leaving it out of this mock makes it undefined, and the send throws.
  checkOtpAllowance: vi.fn().mockResolvedValue(undefined),
  retryPhoneOtp: vi.fn().mockResolvedValue(undefined),
  sendPhoneOtp: vi.fn().mockResolvedValue(undefined),
  verifyPhoneOtp: vi.fn().mockResolvedValue({
    onboardingRequired: true,
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      phone: '+919845012345',
      role: 'buyer',
      isOnboarded: false,
    },
  }),
}));

// /properties is served by a route loader now, so the search is stubbed here
// rather than left to reach a server that is not running.
// The landing page also asks for the city's localities; these tests are about the list.
vi.mock('../features/properties/places.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../features/properties/places.api')>()),
  fetchPlace: vi.fn().mockResolvedValue(null),
  fetchPlaceCities: vi.fn().mockResolvedValue([]),
}));

vi.mock('../shared/api/listings-search.api', () => ({
  searchListings: vi.fn(),
  fetchPublicListing: vi.fn(),
  recordListingView: vi.fn(async () => undefined),
}));

// The account page reads orders too; a partial mock leaves fetchMyOrders
// undefined and the component throws on render.
vi.mock('../shared/api/marketplace.api', () => ({
  fetchSellersNearby: vi.fn().mockResolvedValue({ items: [] }),
  fetchSellerShop: vi.fn(),
  fetchSellersStocking: vi.fn().mockResolvedValue({ items: [] }),
  sendMaterialEnquiry: vi.fn(),
}));

vi.mock('../shared/api/orders.api', async () => {
  const { facetsFrom, pagedFrom } = await import('./catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return {
    fetchCatalogue,
    fetchCataloguePage: pagedFrom(fetchCatalogue),
    fetchCatalogueFacets: facetsFrom(fetchCatalogue),
    fetchMyOrders: vi.fn(),
  };
});

const sku = (skuCode: string, name: string, pricePaise: number) => ({
  id: `uuid-${skuCode}`,
  offerId: `offer-${skuCode}`,
  skuCode,
  name,
  category: 'cement' as const,
  categoryName: 'Cement & binders',
  brand: 'UltraTech',
  brandName: 'UltraTech',
  specification: '50kg bag',
  pricePaise,
  priceRange: { lowPaise: pricePaise - 2000, highPaise: pricePaise + 2000 },
  mrpPaise: pricePaise + 4000,
  unit: 'bag',
  gstRateBp: 2800,
  inStock: true,
  minOrderQty: 5,
  imageUrl: null,
  badge: null,
  deliveryTime: null,
  isQrVerified: true,
  ratingCount: 10,
  averageRating: 4.8,
});

const CATALOGUE = [
  sku('mat-101', 'UltraTech Super Cement (OPC 53 Grade)', 38000),
  sku('mat-102', 'ACC Gold Water Shield Cement (50kg)', 41000),
  sku('mat-104', 'CenturyPly Club Prime BWP Plywood (19mm)', 125000),
];

const LISTING = {
  id: 'uuid-prop-1',
  listingCode: 'PROP-2026-000001',
  title: '3 BHK near Gokul Road',
  description: '',
  purpose: 'sale' as const,
  propertyType: 'apartment' as const,
  localityPublic: 'Gokul Road',
  city: 'Hubballi',
  state: 'Karnataka',
  pincode: '580030',
  bedrooms: 3,
  bathrooms: 2,
  builtUpAreaSqft: 1450,
  salePricePaise: 7500000000,
  monthlyRentPaise: null,
  isVerified: true,
  isAvailable: true,
  coverImageUrl: null,
  publishedAt: '2026-08-17T12:00:00.000Z',
};

beforeEach(async () => {
  const { fetchCatalogue, fetchMyOrders } = await import('../shared/api/orders.api');
  vi.mocked(fetchCatalogue).mockResolvedValue(CATALOGUE);
  vi.mocked(fetchMyOrders).mockResolvedValue([]);

  const { searchListings } = await import('../shared/api/listings-search.api');
  vi.mocked(searchListings).mockResolvedValue({ items: [LISTING], total: 1 });
});

describe('Task 05 — Feature Routes & URL State Integration', () => {
  it('renders /materials from the catalogue the server serves', async () => {
    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/materials'],
    });

    render(<RouterProvider router={memoryRouter} />);

    expect(
      screen.getByRole('heading', { name: 'Construction Materials Marketplace' }),
    ).toBeInTheDocument();
    // Buyers see the server's range, never one seller's exact price.
    expect(await screen.findByText('UltraTech Super Cement (OPC 53 Grade)')).toBeInTheDocument();
    expect(screen.getAllByText('₹360 – ₹400')[0]).toBeInTheDocument();
    expect(screen.queryByText('₹380')).not.toBeInTheDocument();
  });

  it('renders /properties and never ships a phone number to the public list', async () => {
    // Rewritten when the results became data-driven. The old version revealed a
    // fixture's phone number in the list; the public search endpoint now sends
    // no contact details at all, so there is nothing there to leak and nothing
    // to reveal. Contact moved to the listing's own page, behind sign-in.
    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/properties'],
    });

    render(<RouterProvider router={memoryRouter} />);

    expect(
      await screen.findByRole('heading', { name: 'Properties for Buy & Rent' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('3 BHK near Gokul Road')).toBeInTheDocument();
    expect(screen.queryByText('+91 98450 88776')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\+91\s?9\d{4}\s?\d{5}/);
  });

  it('renders /services and never ships a phone number to the public directory', async () => {
    // The provider it used to assert on was a fixture rendered into hard-coded
    // markup; one card even showed a masked phone belonging to nobody. The
    // directory endpoint now sends no contact details at all.
    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/services'],
    });

    render(<RouterProvider router={memoryRouter} />);

    expect(
      await screen.findByRole('heading', { name: 'Find trusted service professionals' }),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\+91\s?9\d{4}\s?\d{5}/);
    expect(document.body.textContent).not.toMatch(/98•/);
  });

  it('renders /auth flow with phone input and OTP steps', async () => {
    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/auth'],
    });

    render(<RouterProvider router={memoryRouter} />);
    expect(screen.getByRole('heading', { name: /Sign in to Buy N Build/i })).toBeInTheDocument();

    const phoneInput = screen.getByPlaceholderText('98450 12345');
    fireEvent.change(phoneInput, { target: { value: '9845012345' } });

    const getOtpBtn = screen.getByRole('button', { name: /Send verification code/i });
    fireEvent.click(getOtpBtn);

    expect(await screen.findByText(/\+91 9845012345/i)).toBeInTheDocument();
    // Six discrete boxes replace the single OTP field.
    expect(screen.getByLabelText(/Digit 6/i)).toBeInTheDocument();
  });

  it('renders /account and /seller dashboard routes', async () => {
    // /account is behind RequireAuth, and both routes are lazy-loaded.
    signInAsBuyer();

    const memoryRouter1 = createMemoryRouter(appRoutes, {
      initialEntries: ['/account'],
    });

    const { unmount } = render(<RouterProvider router={memoryRouter1} />);
    expect(await screen.findByRole('heading', { name: 'My Account' })).toBeInTheDocument();
    unmount();

    const memoryRouter2 = createMemoryRouter(appRoutes, {
      initialEntries: ['/seller'],
    });

    render(<RouterProvider router={memoryRouter2} />);
    expect(
      await screen.findByRole('heading', { name: /Grow Your Business with Buy & Build/i }),
    ).toBeInTheDocument();
  });

  // Guard redirect behaviour is covered in route-guards.test.tsx.
});
