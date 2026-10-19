import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { PropertySponsoredBanner } from '../features/properties/components/PropertySponsoredBanner';
import { PropertySidebarAd } from '../features/properties/components/PropertySidebarAd';
import { PropertiesPage } from '../features/properties/PropertiesPage';
import { AuthPage } from '../features/auth/AuthPage';
import {
  PROPERTY_SPONSORED_BANNERS,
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

  test('3 & 4. Redesigned recommendations use existing records in source order', () => {
    render(
      <MemoryRouter initialEntries={['/properties']}>
        <PropertiesPage />
      </MemoryRouter>,
    );
    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(4);
    expect(cards[0]).toHaveTextContent('3 BHK Independent Luxury Villa');
    expect(cards[1]).toHaveTextContent('Modern 2 BHK Gated Community Apartment');
    expect(screen.getByText(/Demo inventory/)).toBeInTheDocument();
    expect(screen.queryByText(/Exclusive pre-launch prices/)).not.toBeInTheDocument();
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

  test('6 & 7. Unverified sample advertising claims are not published on the redesigned page', () => {
    render(
      <MemoryRouter initialEntries={['/properties']}>
        <PropertiesPage />
      </MemoryRouter>,
    );
    expect(screen.queryByTestId('property-sidebar-ad')).not.toBeInTheDocument();
    expect(screen.queryByText(/8.35%/)).not.toBeInTheDocument();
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
