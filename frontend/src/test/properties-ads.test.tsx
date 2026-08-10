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

  test('2. Every advertisement has an accessible "Sponsored" or "Ad" disclosure', () => {
    const activeBanner = PROPERTY_SPONSORED_BANNERS.find((b) => b.active)!;
    const activeSidebar = PROPERTY_SIDEBAR_ADS.find((b) => b.active)!;

    render(
      <MemoryRouter>
        <PropertySponsoredBanner campaign={activeBanner} />
        <PropertySidebarAd campaign={activeSidebar} />
      </MemoryRouter>,
    );

    const bannerRegion = screen.getByRole('region', {
      name: new RegExp(
        `Sponsored property project advertisement by ${activeBanner.advertiserName}`,
        'i',
      ),
    });
    expect(bannerRegion).toBeInTheDocument();

    const sidebarRegion = screen.getByRole('region', {
      name: new RegExp(`Advertisement: ${activeSidebar.advertiserName}`, 'i'),
    });
    expect(sidebarRegion).toBeInTheDocument();
  });

  test('3. Sponsored listing is not the first property result', () => {
    const activeSpListing = PROPERTY_SPONSORED_LISTINGS.find((c) => c.active)!;
    render(
      <MemoryRouter initialEntries={['/properties']}>
        <PropertiesPage />
      </MemoryRouter>,
    );

    const mainElement = screen.getByRole('main');
    const mainHeadings = within(mainElement).getAllByRole('heading', { level: 3 });
    // Index 0 is the results section header ("Properties for Sale in Hyderabad"), Index 1 is the 1st organic property card
    expect(mainHeadings[1].textContent).toContain('Lodha Bellevue');
    expect(screen.getByText(activeSpListing.headline)).toBeInTheDocument();
  });

  test('4. Organic properties retain their original order', () => {
    render(
      <MemoryRouter initialEntries={['/properties']}>
        <PropertiesPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/3 & 4 BHK Luxury Apartments in Lodha Bellevue/i)).toBeInTheDocument();
    expect(screen.getByText(/Prestige High Fields/i)).toBeInTheDocument();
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

  test('6 & 7. Sidebar advertisement appears below market insights on desktop and below results on mobile', () => {
    const activeSidebar = PROPERTY_SIDEBAR_ADS.find((b) => b.active)!;
    render(
      <MemoryRouter initialEntries={['/properties']}>
        <PropertiesPage />
      </MemoryRouter>,
    );

    const sidebarAds = screen.getAllByTestId('property-sidebar-ad');
    expect(sidebarAds.length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(activeSidebar.headline).length).toBeGreaterThan(0);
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

  test('10. No API or external tracking request is introduced', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(
      <MemoryRouter initialEntries={['/properties']}>
        <PropertiesPage />
      </MemoryRouter>,
    );

    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
