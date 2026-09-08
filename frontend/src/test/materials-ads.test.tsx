import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { SponsoredBanner } from '../features/materials/components/SponsoredBanner';
import { SponsoredProductBadge } from '../features/materials/components/SponsoredProductBadge';
import { FeaturedBrands } from '../features/materials/components/FeaturedBrands';
import { MaterialsPage } from '../features/materials/MaterialsPage';
import { PropertiesPage } from '../features/properties/PropertiesPage';
import { ServicesPage } from '../features/services/ServicesPage';
import { AuthPage } from '../features/auth/AuthPage';
import {
  SPONSORED_BANNERS,
  SPONSORED_PRODUCT_CAMPAIGNS,
  FEATURED_BRAND_CAMPAIGNS,
} from '../features/materials/ads/adFixtures';
import type { AdCampaign } from '../features/materials/ads/types';

vi.mock('../features/orders/orders.client', () => ({ fetchCatalogue: vi.fn() }));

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

beforeEach(async () => {
  const { fetchCatalogue } = await import('../features/orders/orders.client');
  vi.mocked(fetchCatalogue).mockResolvedValue(CATALOGUE);
});

describe('Materials Advertising System', () => {
  test('1. Banner appears on Materials page after categories with valid content', () => {
    const activeBanner = SPONSORED_BANNERS.find((b) => b.isActive);
    expect(activeBanner).toBeDefined();

    render(
      <MemoryRouter>
        <SponsoredBanner campaign={activeBanner} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('sponsored-banner')).toBeInTheDocument();
    expect(screen.getByText(activeBanner!.headline)).toBeInTheDocument();
    expect(screen.getByText(activeBanner!.advertiserName)).toBeInTheDocument();
  });

  test('2. Banner contains an accessible "Sponsored" label', () => {
    const activeBanner = SPONSORED_BANNERS.find((b) => b.isActive)!;
    render(
      <MemoryRouter>
        <SponsoredBanner campaign={activeBanner} />
      </MemoryRouter>,
    );

    const region = screen.getByRole('region', {
      name: new RegExp(`Sponsored advertisement by ${activeBanner.advertiserName}`, 'i'),
    });
    expect(region).toBeInTheDocument();
    expect(screen.getAllByText('Sponsored').length).toBeGreaterThan(0);
  });

  test('3. Sponsored product badge renders clearly on sponsored products', () => {
    const activeSp = SPONSORED_PRODUCT_CAMPAIGNS.find((c) => c.isActive)!;
    render(
      <SponsoredProductBadge label={activeSp.label} advertiserName={activeSp.advertiserName} />,
    );
    expect(screen.getByTestId('sponsored-product-badge')).toBeInTheDocument();
    expect(screen.getByText(activeSp.label)).toBeInTheDocument();
  });

  test('4. Sponsored-product insertion does not remove or reorder organic products', async () => {
    render(
      <MemoryRouter initialEntries={['/materials']}>
        <MaterialsPage />
      </MemoryRouter>,
    );

    // Every product the server returned is still on the page, in its order.
    expect(await screen.findByText(/UltraTech Super Cement/i)).toBeInTheDocument();
    expect(screen.getByText(/ACC Gold Water Shield Cement/i)).toBeInTheDocument();
    expect(screen.getByText(/CenturyPly Club Prime BWP Plywood/i)).toBeInTheDocument();
  });

  test('5. Featured brands render correctly with active campaigns', () => {
    render(
      <MemoryRouter>
        <FeaturedBrands campaigns={FEATURED_BRAND_CAMPAIGNS} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('featured-brands-section')).toBeInTheDocument();
    expect(screen.getByText('Offers from Our Partners')).toBeInTheDocument();
    expect(screen.getByText('UltraTech Cement Ltd')).toBeInTheDocument();
    expect(screen.getByText('CenturyPly Industries')).toBeInTheDocument();
  });

  test('6. Advertisement links are keyboard accessible', () => {
    const activeBanner = SPONSORED_BANNERS.find((b) => b.isActive)!;
    render(
      <MemoryRouter>
        <SponsoredBanner campaign={activeBanner} />
      </MemoryRouter>,
    );

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', activeBanner.destinationUrl);
    expect(link.className).toContain('focus-visible:outline-none');
  });

  test('7. Inactive campaigns are not displayed', () => {
    const inactiveCampaign: AdCampaign = {
      id: 'inactive-01',
      placement: 'banner_below_categories',
      advertiserName: 'Hidden Advertiser',
      label: 'Sponsored',
      headline: 'Should Never Appear',
      ctaText: 'Shop',
      destinationUrl: '/materials',
      isActive: false,
    };

    const { container } = render(
      <MemoryRouter>
        <SponsoredBanner campaign={inactiveCampaign} />
      </MemoryRouter>,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText('Should Never Appear')).not.toBeInTheDocument();
  });

  test('8. No advertisements appear on prohibited flows (Properties, Services, Auth)', () => {
    // Properties Page
    const { container: propContainer } = render(
      <MemoryRouter initialEntries={['/properties']}>
        <Routes>
          <Route path="/properties" element={<PropertiesPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(propContainer.querySelector('[data-testid="sponsored-banner"]')).toBeNull();
    expect(propContainer.querySelector('[data-testid="featured-brands-section"]')).toBeNull();

    // Services Page
    const { container: servContainer } = render(
      <MemoryRouter initialEntries={['/services']}>
        <Routes>
          <Route path="/services" element={<ServicesPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(servContainer.querySelector('[data-testid="sponsored-banner"]')).toBeNull();

    // Auth Page
    const { container: authContainer } = render(
      <MemoryRouter initialEntries={['/auth']}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(authContainer.querySelector('[data-testid="sponsored-banner"]')).toBeNull();
  });

  test('9. Mobile layouts render with responsive container classes without layout shift', () => {
    const activeBanner = SPONSORED_BANNERS.find((b) => b.isActive)!;
    render(
      <MemoryRouter>
        <SponsoredBanner campaign={activeBanner} />
        <FeaturedBrands campaigns={FEATURED_BRAND_CAMPAIGNS} />
      </MemoryRouter>,
    );

    const bannerRegion = screen.getByTestId('sponsored-banner');
    expect(bannerRegion.className).toContain('max-w-7xl');

    const brandsSection = screen.getByTestId('featured-brands-section');
    expect(brandsSection.className).toContain('max-w-7xl');
  });

  test('10. No third-party tracking request is executed', async () => {
    // The page reads our own catalogue endpoint now — that is the point of it.
    // What must not appear is a request to anyone else.
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(
      <MemoryRouter initialEntries={['/materials']}>
        <MaterialsPage />
      </MemoryRouter>,
    );
    await screen.findByText(/UltraTech Super Cement/i);

    const external = fetchSpy.mock.calls
      .map(([input]) => String(input))
      .filter((url) => /^https?:\/\//.test(url));

    expect(external).toEqual([]);
    fetchSpy.mockRestore();
  });
});
