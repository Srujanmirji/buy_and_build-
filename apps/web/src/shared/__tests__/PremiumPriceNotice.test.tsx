import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PremiumPriceNotice } from '../components/PremiumPriceNotice';
import { stubPremium } from '../../test/premiumTestUtils';

describe('PremiumPriceNotice', () => {
  it('says what the price changed from, not just what it is now', async () => {
    stubPremium({
      priceNotice: { previousPricePaise: 39_900, pricePaise: 49_900, changedAt: '2026-08-20T00:00:00.000Z' },
    });

    render(<PremiumPriceNotice />);

    const notice = await screen.findByTestId('premium-price-notice');
    expect(notice).toHaveTextContent('₹399');
    expect(notice).toHaveTextContent('₹499');
    expect(notice).toHaveTextContent('gone up');
  });

  it('reads as a reduction when the price came down', async () => {
    stubPremium({
      priceNotice: { previousPricePaise: 59_900, pricePaise: 49_900, changedAt: '2026-08-20T00:00:00.000Z' },
    });

    render(<PremiumPriceNotice />);

    expect(await screen.findByTestId('premium-price-notice')).toHaveTextContent('come down');
  });

  it('shows nothing when the server sends no notice', async () => {
    stubPremium({ priceNotice: null });

    render(<PremiumPriceNotice />);

    await waitFor(() =>
      expect(screen.queryByTestId('premium-price-notice')).not.toBeInTheDocument(),
    );
  });

  it('tells the server it was seen, so it does not reappear on another device', async () => {
    stubPremium({
      priceNotice: { previousPricePaise: 39_900, pricePaise: 49_900, changedAt: '2026-08-20T00:00:00.000Z' },
    });

    render(<PremiumPriceNotice />);
    (await screen.findByRole('button', { name: 'Got it' })).click();

    await waitFor(() => {
      const acked = vi
        .mocked(globalThis.fetch)
        .mock.calls.some(([input, init]) => String(input).includes('/notice/ack') && init?.method === 'POST');
      expect(acked).toBe(true);
    });
    expect(screen.queryByTestId('premium-price-notice')).not.toBeInTheDocument();
  });
});
