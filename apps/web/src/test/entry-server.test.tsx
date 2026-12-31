// @vitest-environment node
import type { EntryContext } from 'react-router';
import { expect, test, vi } from 'vitest';

import handleRequest from '../entry.server';

// Only the headers are looked at here, so the page itself is an empty document.
vi.mock('react-router', async (original) => ({
  ...(await original<typeof import('react-router')>()),
  ServerRouter: () => <html lang="en" />,
}));

const robotsTag = async (routeId: string, host = 'www.example.test') => {
  const context = { staticHandlerContext: { matches: [{ route: { id: routeId } }] } };
  const answer = await handleRequest(
    new Request(`https://${host}/`, { headers: { host } }),
    200,
    new Headers(),
    context as unknown as EntryContext,
  );
  await answer.text();
  return answer.headers.get('X-Robots-Tag');
};

test('a page of someone’s own asks search engines not to list it', async () => {
  expect(await robotsTag('app/guards/RequireAuthLayout')).toBe('noindex');
});

test('a public page may be listed', async () => {
  expect(await robotsTag('features/materials/routes/MaterialsPage')).toBeNull();
});
