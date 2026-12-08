import { render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appRoutes } from './appRouter';
// root.tsx imports these. Without them axe sees elements the breakpoints hide
// (both the mobile and the desktop header, for example).
import '../styles/global.css';
import '../styles/marketplace.css';

/**
 * axe on the public pages, rendered through the real route table.
 *
 * jsdom has no layout, so axe cannot judge colour contrast here: it reports
 * that rule as incomplete rather than passing it. Contrast needs a real browser.
 */
const PUBLIC_PAGES = [
  '/',
  '/properties',
  '/properties/search',
  '/materials',
  '/checkout',
  '/services',
  '/services/experts',
  '/services/list-your-business',
  '/auth',
  '/support',
  '/privacy',
  '/terms',
  '/about',
  '/contact',
  '/delete-account',
  '/agent',
];

function describeViolations(violations: axe.Result[]): string {
  return violations
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help}\n${v.nodes.map((n) => `  ${n.target.join(' ')}`).join('\n')}`,
    )
    .join('\n');
}

beforeEach(() => {
  // No API in tests: every request fails, so pages show their error states, which axe checks too.
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('accessibility (axe)', () => {
  it.each(PUBLIC_PAGES)('%s has no axe violations', async (path) => {
    render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: [path] })} />);
    await screen.findByRole('main');

    const { violations } = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false } },
    });

    expect(violations, describeViolations(violations)).toEqual([]);
  });
});
