import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './appRouter';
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
  isAvailable: true,
  coverImageUrl: null,
  publishedAt: '2026-08-01T00:00:00.000Z',
};

describe('Task 04 — Homepage & Discovery Hub', () => {
  it('renders homepage hero section with main headline and search tabs', async () => {
    render(<App />);
    // The home route has a loader, so the first render is a tick away.
    await screen.findByRole('main');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Build better.\s*Find faster.\s*Live smarter./,
    );

    expect(screen.getByRole('tab', { name: /Materials/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Properties/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^Services$/ })).toBeInTheDocument();
  });

  it('renders marketplace discovery and the three inventory sections', async () => {
    render(<App />);
    // The home route has a loader, so the first render is a tick away.
    await screen.findByRole('main');

    expect(screen.getByRole('heading', { name: 'Explore Our Marketplace' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Featured Building Materials' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Featured Properties' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Trusted Local Services' })).toBeInTheDocument();
  });

  it('shows no membership price: the price is on the Premium page, beside "free during launch"', async () => {
    // The banner used to print the price the server held — "₹499/month", and
    // "first 3 months free, then ₹499/month". Nothing is charged at launch, so
    // a price on the homepage would read as a charge; only /premium shows it.
    stubPremium({ pricePaise: 49_900, freeTrialMonths: 3 });
    const { container } = render(<App />);

    expect(await screen.findByRole('heading', { name: /Unlock more value/ })).toBeInTheDocument();
    expect(
      screen.getByText('Free during launch. Nothing is charged without asking you first.'),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/₹499/);
    expect(container.textContent).not.toMatch(/months free/i);
  });
  it('shows nothing about membership when it is switched off', async () => {
    stubPremium({ isEnabled: false, pricePaise: null, freeTrialMonths: null });
    render(<App />);

    // The banner is a whole section, and the header button goes with it.
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Go Premium' })).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/BUY & BUILD PREMIUM/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/₹499/)).not.toBeInTheDocument();
  });

  it('sends a visitor to the listing for contact, and never prints a number itself', async () => {
    // This test twice described a bug. First it required that clicking Reveal
    // produce "+91 98450 99887" — a number hard-coded into the component and
    // handed to anyone who asked. Then it required the homepage's own reveal to
    // return the server's number. Now the homepage has no reveal: a card is for
    // deciding whether to look closer, and contact is on the listing's page.
    stubPremium(
      {},
      {
        '/v1/listings/search': { items: [LISTING], total: 1 },
        '/v1/catalogue/skus': [],
      },
    );

    const { container } = render(<App />);

    // One real listing is not enough to fill the row, so the samples stand in.
    expect(await screen.findByRole('heading', { name: 'Skyline Residency' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reveal Contact Number' })).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\+91\s?9\d{4}\s?\d{5}/);
  });
  it('writes its title and description on the server, not after load', async () => {
    // The title used to be set by an effect once the page had loaded, so the
    // HTML a crawler or a link preview read said only "Buy N Build".
    const { meta } = await import('../features/home/routes/HomePage');
    const tags = meta({} as never) as Array<{ title?: string; name?: string; content?: string }>;

    expect(tags.find((tag) => tag.title)?.title).toBe("Buy N Build — India's 3-in-1 Marketplace");
    expect(tags.find((tag) => tag.name === 'description')?.content).toMatch(/marketplace/);
  });
  it('contacts no third-party host while rendering the homepage', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<App />);

    expect(requestedHosts(fetchSpy).filter((host) => host !== 'same-origin')).toEqual([]);
    fetchSpy.mockRestore();
  });
});

describe('Homepage popular property searches', () => {
  it('ask the search page in its own keys, so each chip narrows the results', async () => {
    const { listingQueryFromParams } = await import('../features/properties/property-filters');
    render(<App />);
    // The home route has a loader, so the first render is a tick away.
    await screen.findByRole('main');

    const queryFor = (name: string) => {
      const href = screen.getByRole('link', { name }).getAttribute('href') ?? '';
      const url = new URL(href, 'https://example.test');
      expect(url.pathname).toBe('/properties/search');
      return listingQueryFromParams(url.searchParams, 'Dharwad', new Date('2026-11-04'));
    };

    expect(queryFor('2 BHK Flats')).toMatchObject({ bedrooms: '2', propertyType: 'apartment' });
    expect(queryFor('3 BHK Flats')).toMatchObject({ bedrooms: '3', propertyType: 'apartment' });
    expect(queryFor('Villas')).toMatchObject({ propertyType: 'villa' });
    expect(queryFor('Residential Plots').propertyType).toBe('plot,agricultural');
  });
});
