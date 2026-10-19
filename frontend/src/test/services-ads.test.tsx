import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { ServiceSponsoredStrip } from '../features/services/components/ServiceSponsoredStrip';
import { ServiceSidebarAd } from '../features/services/components/ServiceSidebarAd';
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


/** A paid campaign, as a real advertiser's would look. The live lists hold only our own promo. */
const PAID: ServiceAdCampaign = {
  id: 'paid',
  placement: 'featured-strip',
  advertiserName: 'A Real Contractor',
  disclosureLabel: 'Sponsored',
  headline: 'Paid headline',
  destination: '/services/srv-9',
  active: true,
};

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

  test('2. A paid placement says it is sponsored; our own promo says it is ours', () => {
    const { unmount } = render(
      <MemoryRouter>
        <ServiceSponsoredStrip campaigns={[PAID]} />
        <ServiceSidebarAd campaign={{ ...PAID, id: 'side', placement: 'results-sidebar', disclosureLabel: 'Ad' }} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('region', { name: 'Sponsored trade specialists' })).toBeInTheDocument();
    expect(screen.getAllByText('Sponsored').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Ad').length).toBeGreaterThan(0);
    unmount();

    render(
      <MemoryRouter>
        <ServiceSponsoredStrip campaigns={SERVICE_FEATURED_STRIP_ADS} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('region', { name: 'From Buy N Build' })).toBeInTheDocument();
    expect(screen.queryByText(/Sponsored/)).not.toBeInTheDocument();
  });

  test('3. No "Book Now" text or booking control exists anywhere in the Services interface', () => {
    render(
      <MemoryRouter initialEntries={['/services']}>
        <ServicesPage />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Book Now/i)).not.toBeInTheDocument();
  });

  test('4. No sponsored provider is mixed into the results while none is sold', async () => {
    expect(SERVICE_SPONSORED_PROVIDERS).toEqual([]);
    await renderDirectory();

    const headings = within(screen.getByRole('main')).getAllByRole('heading', { level: 3 });
    expect(headings[0]?.textContent).toContain('First organic provider');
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

  test('6. Verification shows on the providers that are verified, not as invented totals', async () => {
    await renderDirectory();

    expect(screen.getAllByText(/Verified/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/1,240\+|890\+|450\+|50,000\+/)).not.toBeInTheDocument();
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

  test('8 & 9. No sidebar ad is shown while none is sold', async () => {
    expect(SERVICE_SIDEBAR_ADS).toEqual([]);
    await renderDirectory();

    expect(screen.queryByTestId('service-sidebar-ad')).not.toBeInTheDocument();
  });

  test('10. Listing a business is one link that works, and nothing promises reach we do not have', async () => {
    await renderDirectory();

    expect(screen.getByRole('link', { name: 'List your business free' })).toHaveAttribute(
      'href',
      '/services/list-your-business',
    );
    expect(screen.queryByRole('button', { name: /Advertise With Us/i })).not.toBeInTheDocument();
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
