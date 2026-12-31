import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import type { LoaderFunctionArgs } from 'react-router';
import { CheckoutPage } from '../features/materials/routes/CheckoutPage';
import * as materialPage from '../features/materials/routes/MaterialProductDetailPage';
import * as providerPage from '../features/services/routes/ProviderDetailPage';

/**
 * What the server sends for pages whose data lives in the browser or behind a
 * code in the address: a heading instead of a wrong "empty" answer, and a real
 * 404 for a code that does not exist.
 */
vi.mock('../shared/api/orders.api', async (original) => ({
  ...(await original<object>()),
  fetchCataloguePage: vi.fn(async () => ({ items: [], total: 0 })),
}));
vi.mock('../features/services/services.api', async (original) => ({
  ...(await original<object>()),
  serviceCall: vi.fn(async () => {
    const { ApiError } = await import('../shared/api/problem');
    throw new ApiError(404, 'No such professional.');
  }),
}));

const argsFor = (params: Record<string, string>) =>
  ({
    params,
    request: new Request('http://localhost/'),
    context: {},
  }) as unknown as LoaderFunctionArgs;

async function statusOf(pending: Promise<unknown>): Promise<number | undefined> {
  try {
    await pending;
    return undefined;
  } catch (thrown) {
    return (thrown as { init?: { status?: number } }).init?.status;
  }
}

describe('checkout on the server', () => {
  it('has a heading and says it is loading, not that the cart is empty', () => {
    const html = renderToString(
      <MemoryRouter>
        <CheckoutPage />
      </MemoryRouter>,
    );

    expect(html).toMatch(/<h1[^>]*>Checkout<\/h1>/);
    expect(html).toContain('Loading your cart');
    expect(html).not.toMatch(/empty/i);
  });
});

describe('a code that does not exist', () => {
  it('is a 404 for a material', async () => {
    expect(await statusOf(materialPage.loader(argsFor({ productId: 'mat-999999' })))).toBe(404);
  });

  it('is a 404 for a service provider', async () => {
    expect(await statusOf(providerPage.loader(argsFor({ providerCode: 'zzzz-not-real' })))).toBe(
      404,
    );
  });
});

describe('a professional’s own address', () => {
  it.each([
    ['painting', '/services/PRO-1'],
    ['expert_advisory', '/services/experts/PRO-1'],
  ])('for %s is %s, whichever address was opened', async (category, path) => {
    const { serviceCall } = await import('../features/services/services.api');
    vi.mocked(serviceCall).mockResolvedValueOnce({
      provider: { businessName: 'Asha Rao', category, listingCode: 'PRO-1' },
    });

    expect(await providerPage.loader(argsFor({ providerCode: 'PRO-1' }))).toEqual({
      name: 'Asha Rao',
      path,
    });
  });
});
