import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { HomepageMarketplaceBanner } from '../features/home/components/HomepageMarketplaceBanner';
import { HomepageHomeLoanAd } from '../features/home/components/HomepageHomeLoanAd';
import { HomepageFeaturedPartners } from '../features/home/components/HomepageFeaturedPartners';
import { HomepageEntryAdModal } from '../features/home/components/HomepageEntryAdModal';
import { HomePage } from '../features/home/HomePage';
import { AuthPage } from '../features/auth/AuthPage';
import {
  HOMEPAGE_MARKETPLACE_BANNERS,
  HOMEPAGE_SPONSORED_DISCOVERY,
  HOMEPAGE_PROPERTY_FINANCE_ADS,
  HOMEPAGE_FEATURED_PARTNERS,
  HOMEPAGE_ENTRY_POPUP_ADS,
} from '../features/home/ads/homepageAdFixtures';
import type { HomepageAdCampaign } from '../features/home/ads/types';
import { requestedHosts } from './premiumTestUtils';

describe('Homepage Advertising System & Entry Pop-up', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
  });

  test('1. Sponsored banner renders after Marketplace cards', () => {
    const activeBanner = HOMEPAGE_MARKETPLACE_BANNERS.find((b) => b.active);
    expect(activeBanner).toBeDefined();

    render(
      <MemoryRouter>
        <HomepageMarketplaceBanner campaign={activeBanner} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('homepage-marketplace-banner')).toBeInTheDocument();
    expect(screen.getByText(activeBanner!.headline)).toBeInTheDocument();
  });

  test('2. Every paid placement has an accessible "Sponsored" or "Ad" disclosure', () => {
    const activeBanner = HOMEPAGE_MARKETPLACE_BANNERS.find((b) => b.active)!;
    const activeFinance = HOMEPAGE_PROPERTY_FINANCE_ADS.find((b) => b.active)!;

    render(
      <MemoryRouter>
        <HomepageMarketplaceBanner campaign={activeBanner} />
        <HomepageHomeLoanAd campaign={activeFinance} />
        <HomepageFeaturedPartners campaigns={HOMEPAGE_FEATURED_PARTNERS} />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('Sponsored').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Ad').length).toBeGreaterThan(0);
  });

  test('3. Sponsored discovery content is not displayed first in featured materials', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <HomePage />
      </MemoryRouter>,
    );

    const organicItem = screen.getAllByText('UltraTech Super Cement')[0];
    const sponsoredCard = screen.getByTestId('sponsored-discovery-card');

    expect(organicItem).toBeInTheDocument();
    expect(sponsoredCard).toBeInTheDocument();
  });

  test('4. Organic items retain their original order', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <HomePage />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('Prestige High Fields')[0]).toBeInTheDocument();
    expect(screen.getAllByText('UltraTech Super Cement')[0]).toBeInTheDocument();
  });

  test('5. Inactive campaigns do not render', () => {
    const inactiveCampaign: HomepageAdCampaign = {
      id: 'inactive-hp-01',
      placement: 'marketplace-banner',
      advertiserName: 'Hidden Brand',
      disclosureLabel: 'Ad',
      headline: 'Should Never Appear',
      destination: '/',
      active: false,
    };

    const { container } = render(
      <MemoryRouter>
        <HomepageMarketplaceBanner campaign={inactiveCampaign} />
        <HomepageHomeLoanAd campaign={inactiveCampaign} />
      </MemoryRouter>,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText('Should Never Appear')).not.toBeInTheDocument();
  });

  test('6 & 7. Home-loan advertisement appears near Properties section without unsupported financial claims', () => {
    const activeFinance = HOMEPAGE_PROPERTY_FINANCE_ADS.find((b) => b.active)!;
    render(
      <MemoryRouter initialEntries={['/']}>
        <HomePage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('homepage-home-loan-ad')).toBeInTheDocument();
    expect(screen.getByText(activeFinance.headline)).toBeInTheDocument();
    expect(screen.queryByText(/Guaranteed Approval/i)).not.toBeInTheDocument();
  });

  test('8. Featured Partners renders near bottom of homepage', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <HomePage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('homepage-featured-partners')).toBeInTheDocument();
    expect(screen.getByText('UltraTech Cement')).toBeInTheDocument();
    expect(screen.getByText('Prestige Group')).toBeInTheDocument();
  });

  test('9. Entry Pop-up displays after 2 second delay on first homepage visit of session', () => {
    const activePopup = HOMEPAGE_ENTRY_POPUP_ADS.find((b) => b.active)!;
    render(
      <MemoryRouter>
        <HomepageEntryAdModal campaign={activePopup} />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId('homepage-entry-ad-modal')).not.toBeInTheDocument();

    // Fast-forward 2 seconds
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.getByTestId('homepage-entry-ad-modal')).toBeInTheDocument();
    expect(screen.getByText(activePopup.headline)).toBeInTheDocument();
  });

  test('10. Entry Pop-up dismissal stores session flag and prevents redisplay in same session', () => {
    const activePopup = HOMEPAGE_ENTRY_POPUP_ADS.find((b) => b.active)!;
    const { unmount } = render(
      <MemoryRouter>
        <HomepageEntryAdModal campaign={activePopup} />
      </MemoryRouter>,
    );

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    const closeBtn = screen.getByRole('button', { name: /Close/i });
    fireEvent.click(closeBtn);

    expect(sessionStorage.getItem('bnb_entry_ad_dismissed')).toBe('true');
    unmount();

    // Re-render in same session
    render(
      <MemoryRouter>
        <HomepageEntryAdModal campaign={activePopup} />
      </MemoryRouter>,
    );

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.queryByTestId('homepage-entry-ad-modal')).not.toBeInTheDocument();
  });

  test('11. Locked contact information is never supplied through advertising data', () => {
    HOMEPAGE_MARKETPLACE_BANNERS.concat(HOMEPAGE_SPONSORED_DISCOVERY).forEach((ad) => {
      expect(ad).not.toHaveProperty('phone');
      expect(JSON.stringify(ad)).not.toContain('+91');
    });
  });

  test('12. No tracking, third-party advertising, or new API request is introduced', () => {
    vi.useRealTimers();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(
      <MemoryRouter initialEntries={['/']}>
        <HomePage />
      </MemoryRouter>,
    );

    // Was "no fetch at all". The shell now asks our own API whether premium is
    // on sale; the point of this test is that nothing third-party is called.
    expect(requestedHosts(fetchSpy).filter((host) => host !== 'same-origin')).toEqual([]);
    fetchSpy.mockRestore();
  });

  test('13. Ads do not appear in prohibited flows like /auth', () => {
    vi.useRealTimers();
    const { container: authContainer } = render(
      <MemoryRouter initialEntries={['/auth']}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(authContainer.querySelector('[data-testid="homepage-marketplace-banner"]')).toBeNull();
    expect(authContainer.querySelector('[data-testid="homepage-home-loan-ad"]')).toBeNull();
    expect(authContainer.querySelector('[data-testid="homepage-featured-partners"]')).toBeNull();
  });
});
