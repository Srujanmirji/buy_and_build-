import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { zAdminPremium, zPremium } from '@buybuild/contracts/schemas';
import { PremiumPage } from '../features/premium/routes/PremiumPage';
import { PremiumBanner } from '../features/home/components/PremiumBanner';
import { RevealedContacts } from '../features/account/components/RevealedContacts';
import { Footer } from '../app/layouts/Footer';
import { MobileHeader } from '../app/layouts/MobileHeader';
import { PropertiesMegaMenu } from '../app/layouts/PropertiesMegaMenu';
import { SupportPage } from '../features/support/routes/SupportPage';
import { PremiumSettingsView } from '../features/admin/components/PremiumSettingsView';
import { TERMS_OF_SERVICE } from '../features/legal/legal-content';
import { PROPERTY_NAV, navigationContent } from '../features/properties/property-navigation';
import { resetPremiumCache } from '../shared/api/premium.api';
import { stubPremium } from './premiumTestUtils';

/**
 * Free at launch (client, 15 Dec): prices are the ones the admin sets, shown as
 * free for now, and nothing on the site may promise a paid plan, a renewal or a
 * credit that does not exist.
 */
vi.mock('../shared/api/support.api');

afterEach(() => {
  resetPremiumCache();
  vi.restoreAllMocks();
});

function inRouter(node: React.ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}

describe('the Premium page', () => {
  it('shows the admin’s price as free during launch, and the allowance everyone gets', async () => {
    stubPremium({ pricePaise: 49_900, freeMonthlyReveals: 7 });
    const { container } = inRouter(<PremiumPage />);

    expect(await screen.findByText(/free during launch/i)).toBeInTheDocument();
    expect(container).toHaveTextContent(/₹499 a month/);
    expect(container).toHaveTextContent(/7 contact numbers a month/i);
    expect(container).toHaveTextContent(/without telling you the price and asking you first/i);
    // Nothing to buy, so nothing to press.
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('never offers the stored free months: the launch offer has no end date', async () => {
    stubPremium({ freeTrialMonths: 3 });
    const { container } = inRouter(<PremiumPage />);

    await screen.findByText(/free during launch/i);
    expect(container).not.toHaveTextContent(/months? free|free months|3 months/i);
  });

  it('quotes no price when membership is switched off', async () => {
    stubPremium({
      isEnabled: false,
      pricePaise: null,
      freeTrialMonths: null,
      freeMonthlyReveals: 7,
    });
    const { container } = inRouter(<PremiumPage />);

    expect(await screen.findByText(/premium isn’t on offer/i)).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/₹\d/);
    expect(container).toHaveTextContent(/7 contact numbers a month/i);
  });

  it('says so when it cannot load', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    inRouter(<PremiumPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t load/i);
    expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
  });

  it('says it is loading before the answer arrives', () => {
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => undefined));
    inRouter(<PremiumPage />);

    expect(screen.getByRole('status')).toHaveTextContent(/loading/i);
  });
});

describe('every Premium link goes to the Premium page', () => {
  it('the home banner, which quotes the real allowance and no lifted limit', async () => {
    stubPremium({ freeMonthlyReveals: 7 });
    const { container } = inRouter(<PremiumBanner />);

    expect(await screen.findByRole('link', { name: /premium/i })).toHaveAttribute(
      'href',
      '/premium',
    );
    expect(container).not.toHaveTextContent(/lifts that limit|five a month/i);
    expect(container).toHaveTextContent(/7 contact numbers a month/i);
  });

  it('the footer', async () => {
    stubPremium();
    inRouter(<Footer />);

    expect(await screen.findByRole('link', { name: 'Premium' })).toHaveAttribute(
      'href',
      '/premium',
    );
  });

  it('the mobile header', async () => {
    stubPremium();
    inRouter(<MobileHeader />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));

    expect(await screen.findByRole('link', { name: 'Get Premium' })).toHaveAttribute(
      'href',
      '/premium',
    );
  });

  it('the account page, where a button that did nothing is now a link', async () => {
    stubPremium({}, { '/v1/contact-reveals': { monthlyQuota: 7, revealsRemaining: 7, items: [] } });
    inRouter(<RevealedContacts />);

    expect(await screen.findByRole('link', { name: /premium/i })).toHaveAttribute(
      'href',
      '/premium',
    );
    expect(screen.queryByRole('button', { name: /upgrade/i })).not.toBeInTheDocument();
  });
});

describe('a used-up reveal allowance', () => {
  it('says when the reveals come back', async () => {
    stubPremium({}, { '/v1/contact-reveals': { monthlyQuota: 5, revealsRemaining: 0, resetsAt: '2026-12-31T18:30:00.000Z', items: [] } });
    render(
      <MemoryRouter>
        <RevealedContacts />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/They come back on 1 January/)).toBeTruthy();
  });
});

describe('no paid plan, renewal or credit that does not exist', () => {
  it('the Terms promise no subscriptions, renewals or reveal credits', () => {
    const pricing = TERMS_OF_SERVICE.sections.find((section) => section.id === 'pricing');
    const text = pricing?.paragraphs.join(' ') ?? '';

    expect(pricing?.heading).not.toMatch(/subscription/i);
    expect(text).not.toMatch(/subscription|renew|reveal credit|cancel at any time|paid period/i);
    expect(text).toMatch(/free/i);
    expect(text).toMatch(/before (we )?charg/i);
  });

  it('the properties menu sells no seller packages or premium homes', () => {
    inRouter(<PropertiesMegaMenu selectedCity="Dharwad" isOpen onClose={() => undefined} />);

    // "Buy" is the tab it opens on.
    expect(screen.getByText('Budget Homes')).toBeInTheDocument();
    expect(screen.queryByText(/premium homes/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Sell/ }));
    expect(screen.queryByText(/seller packages/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/verified seller badge|premium listing promotion/i),
    ).not.toBeInTheDocument();
  });

  it('no help article mentions subscribed buyers, membership plans or credits', async () => {
    const { container } = inRouter(<SupportPage />);
    const guides = await screen.findAllByRole('button', { name: /read full guide/i });
    let everything = '';
    for (let index = 0; index < guides.length; index += 1) {
      fireEvent.click(screen.getAllByRole('button', { name: /read full guide/i })[0]!);
      everything += container.textContent ?? '';
    }

    expect(everything).not.toMatch(/subscribed buyer|membership plan|reveal credit/i);
  });
});

describe('the admin sets the monthly reveal allowance', () => {
  it('loads it, and saves the number typed', async () => {
    const settings = {
      isEnabled: true,
      pricePaise: 49_900,
      freeTrialMonths: 3,
      freeMonthlyReveals: 5,
      memberMonthlyReveals: 50,
      isBillingEnabled: false,
      isOwnerBillingEnabled: false,
      ownerPricePaise: 49_900,
      previousPricePaise: null,
      priceChangedAt: null,
      updatedAt: '2026-12-15T00:00:00.000Z',
    };
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((_input, init) =>
        Promise.resolve(
          new Response(
            JSON.stringify(
              init?.method === 'PUT' ? { ...settings, freeMonthlyReveals: 7 } : settings,
            ),
            { status: 200 },
          ),
        ),
      );
    render(<PremiumSettingsView />);

    const field = await screen.findByLabelText(/contact reveals per account per month/i);
    expect(field).toHaveValue('5');
    fireEvent.change(field, { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: /save membership settings/i }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/saved/i));
    const put = fetchSpy.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(put?.[1]?.body))).toMatchObject({ freeMonthlyReveals: 7 });
  });

  it('refuses an allowance outside 1 to 1000 before sending it', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          isEnabled: true,
          pricePaise: 49_900,
          freeTrialMonths: 0,
          freeMonthlyReveals: 5,
          memberMonthlyReveals: 50,
          isBillingEnabled: false,
          isOwnerBillingEnabled: false,
          ownerPricePaise: 49_900,
          previousPricePaise: null,
          priceChangedAt: null,
          updatedAt: '2026-12-15T00:00:00.000Z',
        }),
        { status: 200 },
      ),
    );
    render(<PremiumSettingsView />);

    const field = await screen.findByLabelText(/contact reveals per account per month/i);
    for (const value of ['0', '1001', '2.5']) {
      fireEvent.change(field, { target: { value } });
      fireEvent.click(screen.getByRole('button', { name: /save membership settings/i }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/between 1 and 1,?000/i);
    }
    expect(fetchSpy.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
  });
});

describe('the reveal allowance in the contract', () => {
  // Optional for one release while the website could be ahead of the API. The
  // API that sends it is live, so a response without it is now a broken one.
  it('is required of both the public and the admin settings', () => {
    const shared = { isEnabled: true, pricePaise: 49_900, freeTrialMonths: 3 };
    const admin = {
      ...shared,
      memberMonthlyReveals: 50,
      isBillingEnabled: false,
      isOwnerBillingEnabled: false,
      ownerPricePaise: 49_900,
      previousPricePaise: null,
      priceChangedAt: null,
      updatedAt: '2026-12-15T00:00:00.000Z',
    };

    expect(zPremium.safeParse({ ...shared, priceNotice: null }).success).toBe(false);
    expect(zAdminPremium.safeParse(admin).success).toBe(false);
    expect(
      zPremium.safeParse({ ...shared, priceNotice: null, freeMonthlyReveals: 5 }).success,
    ).toBe(true);
    expect(zAdminPremium.safeParse({ ...admin, freeMonthlyReveals: 5 }).success).toBe(true);
  });
});

describe('the admin help says what switching Premium off really does', () => {
  it('names the /premium page, which stays up', async () => {
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => undefined));
    const { container } = render(<PremiumSettingsView />);

    expect(container).not.toHaveTextContent(/removes every mention/i);
    expect(container).toHaveTextContent(/\/premium page stays/i);
  });
});

describe('the properties menus sell no subscription or membership', () => {
  it('no menu section names one', () => {
    const labels = PROPERTY_NAV.map((section) =>
      navigationContent(section, 'Buy', 'Dharwad'),
    ).flatMap((menu) => [...menu.links, ...menu.popular].map((item) => item.label));

    expect(labels.join(' | ')).not.toMatch(/subscription|membership/i);
  });
});
