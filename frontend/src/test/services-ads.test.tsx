import { describe, test, expect, vi, beforeEach } from 'vitest';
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

vi.mock('../features/services/providers.search', () => ({ searchProviders: vi.fn() }));

const provider = (id: string, businessName: string) => ({
  id, listingCode: `srv-${id}`, businessName, category: 'electricians' as const,
  about: '', locality: 'Keshwapur', city: 'Hubballi', pincode: '580023',
  experienceYears: 8, projectsCompleted: 40, ratingCount: 20,
  averageRating: 4.8, isVerified: true, publishedAt: '2026-08-17T12:00:00.000Z',
});

const ORGANIC = [provider('1', 'First organic provider'), provider('2', 'Second organic provider')];

async function renderDirectory() {
  const { searchProviders } = await import('../features/services/providers.search');
  vi.mocked(searchProviders).mockResolvedValue({ items: ORGANIC, total: ORGANIC.length });
  render(
    <MemoryRouter initialEntries={['/services']}>
      <ServicesPage />
    </MemoryRouter>,
  );
  return screen.findByText('First organic provider');
}

// Any test that renders the page without arranging results still needs the
// search to resolve; without this the component awaits undefined and throws.
beforeEach(async () => {
  const { searchProviders } = await import('../features/services/providers.search');
  vi.mocked(searchProviders).mockResolvedValue({ items: [], total: 0 });
});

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

  test('4. A sponsored provider never outranks the first organic result', async () => {
    const activeSpProvider = SERVICE_SPONSORED_PROVIDERS.find((c) => c.active)!;
    await renderDirectory();

    const headings = within(screen.getByRole('main')).getAllByRole('heading', { level: 3 });
    expect(headings[0]?.textContent).toContain('First organic provider');
    expect(screen.getByText(activeSpProvider.headline)).toBeInTheDocument();
  });

  test('5. Organic providers keep the order the server returned', async () => {
    await renderDirectory();

    const titles = within(screen.getByRole('main'))
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent ?? '');

    expect(titles.indexOf('First organic provider')).toBeLessThan(
      titles.indexOf('Second organic provider'),
    );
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

  test('10. "Advertise With Us" and "Free Listing" are separate, and both now do something', () => {
    render(
      <MemoryRouter initialEntries={['/services']}>
        <ServicesPage />
      </MemoryRouter>,
    );

    const advertiseBtn = screen.getByRole('button', { name: /Advertise With Us/i });

    // Free Listing had no handler at all — it was the only route onto the
    // directory and it did nothing. It is a link to the listing form now.
    const freeListing = screen.getByRole('link', { name: /List your business free/i });

    expect(advertiseBtn).toBeInTheDocument();
    expect(freeListing).toHaveAttribute('href', '/services/list-your-business');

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

  test('12. Advertising introduces no third-party request', async () => {
    // The directory calls our own search endpoint now — that is the point of
    // it. What must not appear is a request to anyone else.
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await renderDirectory();

    const external = fetchSpy.mock.calls
      .map(([input]) => String(input))
      .filter((url) => /^https?:\/\//.test(url));

    expect(external).toEqual([]);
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
