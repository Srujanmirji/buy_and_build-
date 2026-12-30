import { afterEach, expect, test, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ReferenceDirectory } from '../../services/components/ReferenceDirectory';
import { MaterialsPage } from '../routes/MaterialsPage';

afterEach(() => vi.unstubAllGlobals());

test.each([
  ['materials', <MaterialsPage />, '/materials?search=cement', '/v1/catalogue/skus?'],
  ['providers', <ReferenceDirectory expert={false} />, '/services?q=a', '/v1/providers/search'],
  ['experts', <ReferenceDirectory expert />, '/experts?q=a', '/v1/services/experts'],
])('leaving the %s search stops its request', async (_name, page, address, path) => {
  const signals: AbortSignal[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (url.includes(path) && init?.signal) signals.push(init.signal);
      return new Promise(() => undefined);
    }),
  );
  const { unmount } = render(<MemoryRouter initialEntries={[address]}>{page}</MemoryRouter>);
  await waitFor(() => expect(signals.length).toBeGreaterThan(0));

  unmount();

  expect(signals.every((signal) => signal.aborted)).toBe(true);
});
