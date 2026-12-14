import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { AdSlot } from '../components/AdSlot';

const AD = {
  id: '11111111-1111-4111-8111-111111111111',
  placement: 'property_detail_sidebar',
  advertiserName: 'Acme Homes',
  headline: 'Homes near Vidyanagar',
  ctaLabel: 'See homes',
  imageUrl: '/v1/ads/11111111-1111-4111-8111-111111111111/image?v=abc',
  clickUrl: '/v1/ads/11111111-1111-4111-8111-111111111111/click',
};

function serve(body: unknown, ok = true) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    void input;
    return new Response(JSON.stringify(body), { status: ok ? 200 : 500 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/**
 * Lets a test say when the ad scrolls into view. The ad starts being watched
 * in an effect that can run after it is on the page, so wait for isWatching
 * before scrolling; a scroll before that would otherwise go nowhere.
 */
function observeViewport() {
  let callback: IntersectionObserverCallback | null = null;
  let isConnected = false;
  class Observer {
    constructor(cb: IntersectionObserverCallback) {
      callback = cb;
    }
    observe() {
      isConnected = true;
    }
    // A browser reports nothing more once an observer is disconnected.
    disconnect() {
      isConnected = false;
    }
  }
  vi.stubGlobal('IntersectionObserver', Observer);
  const scrollIntoView = (intersectionRatio: number) => {
    if (callback === null) throw new Error('The ad is not being watched yet.');
    if (!isConnected) return;
    callback(
      [{ isIntersecting: intersectionRatio > 0, intersectionRatio } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
  };
  return { scrollIntoView, isWatching: () => isConnected };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AdSlot', () => {
  it('shows the live ad as one sponsored link, asking for the right placement and city', async () => {
    const fetchMock = serve({ ad: AD });
    render(<AdSlot placement="property_detail_sidebar" city="Hubballi" variant="card" />);

    const link = await screen.findByRole('link', { name: /Homes near Vidyanagar/ });
    expect(link).toHaveAttribute('href', AD.clickUrl);
    expect(link).toHaveAttribute('rel', expect.stringContaining('sponsored'));
    expect(screen.getByText('Sponsored · Acme Homes')).toBeInTheDocument();
    expect(screen.getByText('See homes')).toBeInTheDocument();
    expect(
      screen.getByRole('complementary', { name: 'Sponsored by Acme Homes' }),
    ).toBeInTheDocument();
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      '/v1/ads?placement=property_detail_sidebar&city=Hubballi',
    );
  });

  it('renders nothing at all while loading, with no ad, or when the request fails', async () => {
    const fetchMock = serve({ ad: null });
    const { container, rerender } = render(
      <AdSlot placement="property_search_inline" city="Pune" variant="banner" />,
    );
    expect(container).toBeEmptyDOMElement();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(container).toBeEmptyDOMElement();

    serve({ message: 'down' }, false);
    rerender(<AdSlot placement="property_search_inline" city="Mysuru" variant="banner" />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(container).toBeEmptyDOMElement();

    serve({ ad: { id: 'not-the-shape' } });
    rerender(<AdSlot placement="property_search_inline" city="Dharwad" variant="banner" />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(container).toBeEmptyDOMElement();
  });

  it('counts an impression once, and only after the ad is on screen', async () => {
    const { scrollIntoView, isWatching } = observeViewport();
    const fetchMock = serve({ ad: AD });
    render(<AdSlot placement="property_detail_sidebar" city={null} variant="card" />);
    await screen.findByRole('link', { name: /Homes near Vidyanagar/ });
    await waitFor(() => expect(isWatching()).toBe(true));

    const impressions = () =>
      fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/impressions'));
    scrollIntoView(0);
    expect(impressions()).toHaveLength(0);
    // A sliver on screen is not a view.
    scrollIntoView(0.1);
    expect(impressions()).toHaveLength(0);

    scrollIntoView(0.6);
    expect(impressions()).toHaveLength(1);
    expect(impressions()[0]?.[1]).toMatchObject({ method: 'POST', keepalive: true });
    // Scrolling away and back is the same visit, not another view.
    scrollIntoView(1);
    expect(impressions()).toHaveLength(1);
  });
});
