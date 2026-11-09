import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { ConsentedInsights } from '../components/ConsentedInsights';

vi.mock('@vercel/analytics/react', () => ({ Analytics: () => <span>vercel-analytics</span> }));
vi.mock('@vercel/speed-insights/react', () => ({ SpeedInsights: () => <span>speed-insights</span> }));

const KEY = 'buybuild_cookie_consent_v1';
const consent = (analytics: boolean) =>
  JSON.stringify({ version: 1, analytics, marketing: false, updatedAt: '2026-11-09T00:00:00.000Z' });

/** The cookie notice promises optional analytics stay off unless the visitor allows them. */
describe('Vercel Analytics and Speed Insights', () => {
  afterEach(() => localStorage.clear());

  test('load nothing for a visitor who has not answered, or who said no', () => {
    const { unmount } = render(<ConsentedInsights />);
    expect(screen.queryByText('vercel-analytics')).not.toBeInTheDocument();
    unmount();

    localStorage.setItem(KEY, consent(false));
    render(<ConsentedInsights />);
    expect(screen.queryByText('speed-insights')).not.toBeInTheDocument();
  });

  test('load once analytics are allowed, and stop when the choice is withdrawn', () => {
    render(<ConsentedInsights />);

    act(() => {
      localStorage.setItem(KEY, consent(true));
      window.dispatchEvent(new Event('buybuild:cookie-consent-changed'));
    });
    expect(screen.getByText('vercel-analytics')).toBeInTheDocument();
    expect(screen.getByText('speed-insights')).toBeInTheDocument();

    act(() => {
      localStorage.setItem(KEY, consent(false));
      window.dispatchEvent(new Event('buybuild:cookie-consent-changed'));
    });
    expect(screen.queryByText('vercel-analytics')).not.toBeInTheDocument();
  });
});
