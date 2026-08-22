import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../app/App';
import { requestedHosts, stubPremium } from './premiumTestUtils';

const LISTING = {
  id: '11111111-1111-4111-8111-111111111111',
  listingCode: 'prp-900',
  title: '3 BHK near Gokul Road',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Gokul Road',
  city: 'Hubballi',
  state: 'KARNATAKA',
  salePricePaise: 8_500_000_00,
  monthlyRentPaise: null,
  builtUpAreaSqft: 1450,
  isVerified: true,
  coverImageUrl: null,
  publishedAt: '2026-08-01T00:00:00.000Z',
};

describe('Task 04 — Homepage & Discovery Hub', () => {
  it('renders homepage hero section with main headline and search tabs', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Build better.\s*Find faster.\s*Live smarter./,
    );

    expect(screen.getByRole('tab', { name: /Order Materials/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Properties/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Local Services/ })).toBeInTheDocument();
  });

  it('omits the marketplace pillars and renders the featured discovery section', () => {
    render(<App />);

    expect(
      screen.queryByRole('heading', { name: 'Three Marketplaces. One Platform.' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Featured Building Materials' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Featured Property Listings' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Verified Local Trade Professionals' }),
    ).toBeInTheDocument();
  });

  it('renders integer paise money values formatted in INR', async () => {
    // The membership price came from a hard-coded "₹499/month" in the banner.
    // It now comes from the server, so the test has to say what the server says.
    stubPremium({ pricePaise: 49_900 });
    render(<App />);

    // 38000 paise -> ₹380
    expect(screen.getAllByText('₹380')[0]).toBeInTheDocument();
    expect(await screen.findByText(/₹499\/month/)).toBeInTheDocument();
  });

  it('shows nothing about membership when it is switched off', async () => {
    stubPremium({ isEnabled: false, pricePaise: null, freeTrialMonths: null });
    render(<App />);

    // The banner is a whole section, and the header button goes with it.
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Go Premium' })).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/BUY & BUILD PREMIUM/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/₹499/)).not.toBeInTheDocument();
  });

  it('reveals the number the server gives, never one of its own', async () => {
    // This test twice described a bug. First it required that clicking Reveal
    // produce "+91 98450 99887" — a number hard-coded into the component and
    // handed to anyone who asked. Then, once that was removed, it required
    // that reveal never work at all. Now there is an endpoint, and the only
    // number that may appear is the one it returns.
    stubPremium(
      {},
      {
        '/v1/listings/search': { items: [LISTING], total: 1 },
        '/v1/catalogue/skus': [],
        '/v1/providers/search': { items: [], total: 0 },
        '/v1/contact-reveals': {
          subjectType: 'listing',
          subjectCode: 'prp-900',
          name: '3 BHK near Gokul Road',
          phone: '+919812345678',
          revealsRemaining: 4,
          wasAlreadyRevealed: false,
        },
      },
    );

    render(<App />);

    const revealBtn = (await screen.findAllByRole('button', { name: 'Reveal Contact Number' }))[0];
    fireEvent.click(revealBtn);

    expect(await screen.findByText('+919812345678')).toBeInTheDocument();
    expect(screen.queryByText('+91 98450 99887')).not.toBeInTheDocument();
  });

  it('verifies document title is updated on homepage mount', async () => {
    render(<App />);
    // The title is set by an effect, so waiting for it is what the browser does
    // too — asserting synchronously only passed while nothing else set a title.
    await waitFor(() =>
      expect(document.title).toBe("Buy N Build — India's 3-in-1 Marketplace"),
    );
  });

  it('contacts no third-party host while rendering the homepage', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<App />);

    expect(requestedHosts(fetchSpy).filter((host) => host !== 'same-origin')).toEqual([]);
    fetchSpy.mockRestore();
  });
});
