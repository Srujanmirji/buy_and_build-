import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { HomepageMarketplaceBanner } from '../features/home/components/HomepageMarketplaceBanner';
import { HomepageHomeLoanAd } from '../features/home/components/HomepageHomeLoanAd';
import { HomePage } from '../features/home/HomePage';
import { AuthPage } from '../features/auth/AuthPage';
import {
  HOMEPAGE_MARKETPLACE_BANNERS,
  HOMEPAGE_SPONSORED_DISCOVERY,
  HOMEPAGE_PROPERTY_FINANCE_ADS,
} from '../features/home/ads/homepageAdFixtures';
import type { HomepageAdCampaign } from '../features/home/ads/types';
import { requestedHosts } from './premiumTestUtils';

/**
 * The homepage carries one promo slot, filled with our own promo until a real
 * advertiser signs. The slots used to show Tata, HDFC, UltraTech, Prestige,
 * Bosch and a Sobha pop-up — none of them advertisers.
 */
const PAID: HomepageAdCampaign = {
  id: 'test-paid',
  placement: 'marketplace-banner',
  advertiserName: 'A Real Advertiser',
  disclosureLabel: 'Sponsored',
  headline: 'A paid headline',
  destination: '/materials',
  active: true,
};

describe('Homepage promos', () => {
  test('the one promo slot shows our own promo, labelled as ours', () => {
    const active = HOMEPAGE_MARKETPLACE_BANNERS.filter((b) => b.active);
    expect(active).toHaveLength(1);

    render(
      <MemoryRouter>
        <HomepageMarketplaceBanner campaign={active[0]} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('homepage-marketplace-banner')).toBeInTheDocument();
    expect(screen.getByText(active[0]!.headline)).toBeInTheDocument();
    expect(screen.getByText('From Buy N Build')).toBeInTheDocument();
  });

  test('no other homepage ad list holds anything until a real advertiser signs', () => {
    expect(HOMEPAGE_SPONSORED_DISCOVERY).toEqual([]);
    expect(HOMEPAGE_PROPERTY_FINANCE_ADS).toEqual([]);
  });

  test('a paid placement, when there is one, says so', () => {
    render(
      <MemoryRouter>
        <HomepageMarketplaceBanner campaign={PAID} />
        <HomepageHomeLoanAd campaign={{ ...PAID, id: 'loan', placement: 'property-finance' }} />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('Sponsored')).toHaveLength(2);
  });

  test('inactive campaigns do not render', () => {
    const { container } = render(
      <MemoryRouter>
        <HomepageMarketplaceBanner campaign={{ ...PAID, active: false }} />
        <HomepageHomeLoanAd campaign={{ ...PAID, active: false }} />
      </MemoryRouter>,
    );

    expect(container).toBeEmptyDOMElement();
  });

  test('the homepage shows no pop-up and no third-party brand as a partner', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <HomePage />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    for (const brand of [/UltraTech/, /Prestige/, /Sobha/, /HDFC/, /Tata Tiscon/, /Bosch/]) {
      expect(screen.queryByText(brand)).not.toBeInTheDocument();
    }
  });

  test('locked contact information is never supplied through promo data', () => {
    HOMEPAGE_MARKETPLACE_BANNERS.forEach((ad) => {
      expect(ad).not.toHaveProperty('phone');
      expect(JSON.stringify(ad)).not.toContain('+91');
    });
  });

  test('no third-party request is introduced', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(
      <MemoryRouter initialEntries={['/']}>
        <HomePage />
      </MemoryRouter>,
    );

    expect(requestedHosts(fetchSpy).filter((host) => host !== 'same-origin')).toEqual([]);
    fetchSpy.mockRestore();
  });

  test('promos do not appear in prohibited flows like /auth', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/auth']}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(container.querySelector('[data-testid="homepage-marketplace-banner"]')).toBeNull();
  });
});
