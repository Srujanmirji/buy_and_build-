import { describe, test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { PropertySponsoredBanner } from '../features/properties/components/PropertySponsoredBanner';
import { PropertySidebarAd } from '../features/properties/components/PropertySidebarAd';
import { PropertiesPage } from '../features/properties/PropertiesPage';
import { AuthPage } from '../features/auth/AuthPage';
import {
  PROPERTY_SPONSORED_BANNERS,
  PROPERTY_SPONSORED_LISTINGS,
  PROPERTY_SIDEBAR_ADS,
} from '../features/properties/ads/propertyAdFixtures';
import type { PropertyAdCampaign } from '../features/properties/ads/types';

/**
 * The page now renders listings from the server rather than from two
 * hand-written cards, so these use a stubbed search. The rules being checked
 * are unchanged: an ad may sit alongside the results but must never outrank or
 * reorder them.
 */
vi.mock('../features/properties/listings.search', () => ({ searchListings: vi.fn() }));

const listing = (id: string, title: string) => ({
  id, listingCode: `PROP-2026-${id}`, title, description: '',
  purpose: 'sale' as const, propertyType: 'apartment' as const,
  localityPublic: 'Gokul Road', city: 'Hubballi', state: 'Karnataka', pincode: '580030',
  bedrooms: 3, bathrooms: 2, builtUpAreaSqft: 1450,
  salePricePaise: 7500000000, monthlyRentPaise: null, isVerified: true, isAvailable: true,
  coverImageUrl: null, publishedAt: '2026-08-17T12:00:00.000Z',
});

const ORGANIC = [listing('000001', 'First organic listing'), listing('000002', 'Second organic listing')];

async function renderPageWithResults() {
  const { searchListings } = await import('../features/properties/listings.search');
  vi.mocked(searchListings).mockResolvedValue({ items: ORGANIC, total: ORGANIC.length });
  render(
    <MemoryRouter initialEntries={['/properties']}>
      <PropertiesPage />
    </MemoryRouter>,
  );
  return screen.findByText('First organic listing');
}

/** The results, by their heading — the page sits inside the layout's <main>. */
const resultsRegion = () => screen.getByRole('region', { name: /^Properties (for sale|to rent) in/ });

describe('Properties Advertising System', () => {
  test('1. Sponsored banner appears on Properties page after Quick Filters', () => {
    const activeBanner = PROPERTY_SPONSORED_BANNERS.find((b) => b.active);
    expect(activeBanner).toBeDefined();

    render(
      <MemoryRouter>
        <PropertySponsoredBanner campaign={activeBanner} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('property-sponsored-banner')).toBeInTheDocument();
    expect(screen.getByText(activeBanner!.headline)).toBeInTheDocument();
    expect(screen.getByText(activeBanner!.advertiserName)).toBeInTheDocument();
  });

  test('2. A paid advertisement says it is sponsored; our own promo says it is ours', () => {
    const paid: PropertyAdCampaign = {
      id: 'paid',
      placement: 'results-banner',
      advertiserName: 'A Real Developer',
      disclosureLabel: 'Sponsored',
      headline: 'Paid headline',
      destination: '/properties',
      active: true,
    };
    const ours = PROPERTY_SPONSORED_BANNERS.find((b) => b.active)!;

    render(
      <MemoryRouter>
        <PropertySponsoredBanner campaign={paid} />
        <PropertySponsoredBanner campaign={ours} />
        <PropertySidebarAd campaign={{ ...paid, id: 'side', placement: 'sidebar', disclosureLabel: 'Ad' }} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('region', { name: 'Sponsored by A Real Developer' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'From Buy N Build' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Advertisement: A Real Developer' })).toBeInTheDocument();
  });

  test('3. No sponsored listing is mixed into the results while none is sold', async () => {
    expect(PROPERTY_SPONSORED_LISTINGS).toEqual([]);
    await renderPageWithResults();

    // Every level-3 heading in the results is a card; the first must be a real listing.
    const headings = within(resultsRegion()).getAllByRole('heading', { level: 3 });
    expect(headings[0]?.textContent).toContain('First organic listing');
    expect(screen.queryByText(/Sponsored Listing/i)).not.toBeInTheDocument();
  });

  test('4. Organic listings keep the order the server returned', async () => {
    await renderPageWithResults();

    const titles = within(resultsRegion())
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent ?? '');

    expect(titles.indexOf('First organic listing')).toBeLessThan(
      titles.indexOf('Second organic listing'),
    );
  });

  test('5. Inactive campaigns do not render', () => {
    const inactiveBanner: PropertyAdCampaign = {
      id: 'inactive-prop-01',
      placement: 'results-banner',
      advertiserName: 'Hidden Developer',
      disclosureLabel: 'Ad',
      headline: 'Should Never Render',
      destination: '/properties',
      active: false,
    };

    const { container } = render(
      <MemoryRouter>
        <PropertySponsoredBanner campaign={inactiveBanner} />
        <PropertySidebarAd campaign={inactiveBanner} />
      </MemoryRouter>,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText('Should Never Render')).not.toBeInTheDocument();
  });

  test('6 & 7. No sidebar ad and no invented market data beside the results', async () => {
    expect(PROPERTY_SIDEBAR_ADS).toEqual([]);
    await renderPageWithResults();

    expect(screen.queryByTestId('property-sidebar-ad')).not.toBeInTheDocument();
    // The sidebar used to show Hyderabad price trends on every city's page.
    expect(screen.queryByText(/HITEC City|Gachibowli|Price Trends|8\.35%/)).not.toBeInTheDocument();
  });

  test('8. Advertisement links are keyboard accessible', () => {
    const activeBanner = PROPERTY_SPONSORED_BANNERS.find((b) => b.active)!;
    render(
      <MemoryRouter>
        <PropertySponsoredBanner campaign={activeBanner} />
      </MemoryRouter>,
    );

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', activeBanner.destination);
    expect(link.className).toContain('focus-visible:outline-none');
  });

  test('9. No ads appear in prohibited contact or authentication areas', () => {
    const { container: authContainer } = render(
      <MemoryRouter initialEntries={['/auth']}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(authContainer.querySelector('[data-testid="property-sponsored-banner"]')).toBeNull();
    expect(authContainer.querySelector('[data-testid="property-sidebar-ad"]')).toBeNull();
  });

  test('10. Advertising introduces no third-party request', async () => {
    // The page does call our own search endpoint now — that is the point of it.
    // What must not appear is a request to anyone else: ad networks and
    // tracking pixels are exactly what this guards.
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await renderPageWithResults();

    const hosts = fetchSpy.mock.calls
      .map(([input]) => String(input))
      .filter((url) => /^https?:\/\//.test(url));

    expect(hosts).toEqual([]);
    fetchSpy.mockRestore();
  });
});
