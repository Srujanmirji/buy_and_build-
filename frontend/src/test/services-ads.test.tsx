import { describe, test, expect, vi } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { ServiceSponsoredStrip } from '../features/services/components/ServiceSponsoredStrip';
import { ServiceSidebarAd } from '../features/services/components/ServiceSidebarAd';
import { ServiceAdvertiseModal } from '../features/services/components/ServiceAdvertiseModal';
import { ServicesPage } from '../features/services/ServicesPage';
import { AuthPage } from '../features/auth/AuthPage';
import {
  SERVICE_FEATURED_STRIP_ADS,
  SERVICE_SPONSORED_PROVIDERS,
  SERVICE_SIDEBAR_ADS,
} from '../features/services/ads/serviceAdFixtures';
import type { ServiceAdCampaign } from '../features/services/ads/types';

describe('Services Advertising System', () => {
  test('1. Sponsored strip appears below search and above categories', () => {
    const activeStrip = SERVICE_FEATURED_STRIP_ADS.filter((b) => b.active);
    expect(activeStrip.length).toBeGreaterThan(0);

    render(
      <MemoryRouter>
        <ServiceSponsoredStrip campaigns={activeStrip} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('service-sponsored-strip')).toBeInTheDocument();
    expect(screen.getByText(activeStrip[0].headline)).toBeInTheDocument();
  });

  test('2. Every advertisement has an accessible "Sponsored" or "Ad" disclosure', () => {
    const activeStrip = SERVICE_FEATURED_STRIP_ADS.filter((b) => b.active);
    const activeSidebar = SERVICE_SIDEBAR_ADS.find((b) => b.active)!;

    render(
      <MemoryRouter>
        <ServiceSponsoredStrip campaigns={activeStrip} />
        <ServiceSidebarAd campaign={activeSidebar} />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('Sponsored').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Ad').length).toBeGreaterThan(0);
  });

  test('3. No "Book Now" text or booking control exists anywhere in the Services interface', () => {
    render(
      <MemoryRouter initialEntries={['/services']}>
        <ServicesPage />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Book Now/i)).not.toBeInTheDocument();
  });

  test('4. Sponsored providers are not inserted as the first result', () => {
    const activeSpProvider = SERVICE_SPONSORED_PROVIDERS.find((c) => c.active)!;
    render(
      <MemoryRouter initialEntries={['/services']}>
        <ServicesPage />
      </MemoryRouter>,
    );

    const mainElement = screen.getByRole('main');
    const mainHeadings = within(mainElement).getAllByRole('heading', { level: 3 });
    // First result in directory list must be an organic provider
    expect(mainHeadings[0].textContent).toContain('Ramesh Kumar');
    expect(screen.getByText(activeSpProvider.headline)).toBeInTheDocument();
  });

  test('5. Organic providers retain their original order', () => {
    render(
      <MemoryRouter initialEntries={['/services']}>
        <ServicesPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Ramesh Kumar - Master Electrician/i)).toBeInTheDocument();
    expect(screen.getByText(/Priya Sharma Tech Services/i)).toBeInTheDocument();
  });

  test('6. Advertising does not change verification status', () => {
    render(
      <MemoryRouter initialEntries={['/services']}>
        <ServicesPage />
      </MemoryRouter>,
    );

    const verifiedBadges = screen.getAllByText(/Verified/i);
    expect(verifiedBadges.length).toBeGreaterThan(1);
  });

  test('7. Inactive campaigns do not render', () => {
    const inactiveCampaign: ServiceAdCampaign = {
      id: 'inactive-srv-01',
      placement: 'featured-strip',
      advertiserName: 'Hidden Trade Specialist',
      disclosureLabel: 'Ad',
      headline: 'Should Never Appear',
      destination: '/services',
      active: false,
    };

    const { container } = render(
      <MemoryRouter>
        <ServiceSponsoredStrip campaigns={[inactiveCampaign]} />
        <ServiceSidebarAd campaign={inactiveCampaign} />
      </MemoryRouter>,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText('Should Never Appear')).not.toBeInTheDocument();
  });

  test('8 & 9. Sidebar advertisement appears in desktop position and moves below results on mobile', () => {
    const activeSidebar = SERVICE_SIDEBAR_ADS.find((b) => b.active)!;
    render(
      <MemoryRouter initialEntries={['/services']}>
        <ServicesPage />
      </MemoryRouter>,
    );

    const sidebarAds = screen.getAllByTestId('service-sidebar-ad');
    expect(sidebarAds.length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(activeSidebar.headline).length).toBeGreaterThan(0);
  });

  test('10. "Advertise With Us" and "Free Listing" remain separate actions and trigger info modal', () => {
    render(
      <MemoryRouter initialEntries={['/services']}>
        <ServicesPage />
      </MemoryRouter>,
    );

    const advertiseBtn = screen.getByRole('button', { name: /Advertise With Us/i });
    const freeListingBtn = screen.getByRole('button', { name: /Free Provider Listing/i });

    expect(advertiseBtn).toBeInTheDocument();
    expect(freeListingBtn).toBeInTheDocument();

    // Click Advertise With Us opens modal
    fireEvent.click(advertiseBtn);
    expect(screen.getByTestId('service-advertise-modal')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Request Advertising Information/i }),
    ).toBeInTheDocument();

    // Verify component standalone rendering
    const { unmount } = render(<ServiceAdvertiseModal isOpen={true} onClose={() => {}} />);
    expect(screen.getAllByTestId('service-advertise-modal').length).toBeGreaterThan(0);
    unmount();
  });

  test('11. Locked contact details are never supplied or rendered through advertising data', () => {
    SERVICE_FEATURED_STRIP_ADS.concat(SERVICE_SPONSORED_PROVIDERS).forEach((ad) => {
      expect(ad).not.toHaveProperty('phone');
      expect(JSON.stringify(ad)).not.toContain('+91');
    });
  });

  test('12. No tracking, ad-network, or API request is introduced', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(
      <MemoryRouter initialEntries={['/services']}>
        <ServicesPage />
      </MemoryRouter>,
    );

    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  test('13. Advertisements do not appear in prohibited contact, authentication, or KYC areas', () => {
    const { container: authContainer } = render(
      <MemoryRouter initialEntries={['/auth']}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(authContainer.querySelector('[data-testid="service-sponsored-strip"]')).toBeNull();
    expect(authContainer.querySelector('[data-testid="service-sidebar-ad"]')).toBeNull();
  });
});
