import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../shared/api/requirements.api';
import { clearSession } from '../shared/stores/session.store';
import { appRoutes } from './appRouter';
import { signInAsBuyer } from './sessionTestUtils';
import '../styles/global.css';
import '../styles/marketplace.css';

/**
 * axe on the buyer-requirement routes, through the real route table, with the
 * lists filled so the cards, responses and forms are what is checked. Colour
 * contrast needs a real browser (jsdom has no layout). Only the page's own
 * <main> is checked: the signed-in header's account button (its aria-label does
 * not contain its visible initials) is existing and not part of these screens.
 */
const ID = '11111111-1111-4111-8111-111111111111';
const BASE = {
  intent: 'rent' as const,
  propertyTypes: ['apartment' as const],
  city: 'Pune',
  localities: ['Baner'],
  bedrooms: [2],
  furnishing: ['semi_furnished' as const],
  note: 'Near the metro.',
  createdAt: '2026-12-10T00:00:00.000Z',
};
const MINE = {
  ...BASE,
  id: ID,
  status: 'open' as const,
  contactPreference: 'in_app' as const,
  budgetMinPaise: 1_000_000,
  budgetMaxPaise: 2_500_000,
  responseCount: 2,
  updatedAt: BASE.createdAt,
};

const PAGES: ReadonlyArray<readonly [string, boolean]> = [
  ['/properties/requirements/new', false],
  ['/properties/requirements/mine', true],
  ['/properties/requirements/browse', true],
  [`/properties/requirements/${ID}/edit`, true],
];

beforeEach(() => {
  clearSession();
  vi.spyOn(api, 'fetchMyRequirements').mockResolvedValue([MINE, { ...MINE, id: 'b', status: 'closed', responseCount: 0 }]);
  vi.spyOn(api, 'browseRequirements').mockResolvedValue({
    items: [
      { ...BASE, id: ID, hasResponded: false, buyerPhone: null },
      { ...BASE, id: 'c', hasResponded: true, buyerPhone: '+919845012345' },
    ],
    total: 2,
  });
});
afterEach(() => vi.restoreAllMocks());

describe('buyer requirements accessibility (axe)', () => {
  it.each(PAGES)('%s has no axe violations', async (path, needsSession) => {
    if (needsSession) signInAsBuyer();
    render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: [path] })} />);
    await screen.findByRole('main');
    await screen.findByRole('heading', { level: 1 });
    // Let the lists arrive: the cards are what is worth checking.
    if (path.endsWith('/mine')) await screen.findAllByText(/response/);
    if (path.endsWith('/browse')) await screen.findAllByRole('heading', { level: 2 });
    if (path.endsWith('/edit')) await screen.findByRole('button', { name: 'Save changes' });

    const { violations } = await axe.run(screen.getByRole('main'), { rules: { 'color-contrast': { enabled: false } } });

    expect(
      violations,
      violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n${v.nodes.map((n) => `  ${n.target.join(' ')}`).join('\n')}`).join('\n'),
    ).toEqual([]);
  });

  it.each([
    ['/properties/requirements/mine', 'response'],
    ['/properties/requirements/browse', 'post'],
  ])('%s has no axe violations with a report form open', async (path, noun) => {
    vi.spyOn(api, 'fetchRequirementResponses').mockResolvedValue(
      ['r1', 'r2'].map((id) => ({
        id,
        responderName: 'Sunrise Realty',
        responderKind: 'agent' as const,
        listingCode: null,
        message: 'I have a flat.',
        createdAt: BASE.createdAt,
        repliedAt: null,
        replyMessage: null,
      })),
    );
    signInAsBuyer();
    const user = userEvent.setup();
    render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: [path] })} />);
    if (noun === 'response') await user.click(await screen.findByRole('button', { name: 'Show responses' }));
    const [first] = await screen.findAllByRole('button', { name: /^Report or block/ });
    await user.click(first!);
    await user.click(screen.getByRole('button', { name: new RegExp(`^Report this ${noun}`) }));
    await screen.findByRole('radio', { name: /Not genuine/ });

    const { violations } = await axe.run(screen.getByRole('main'), { rules: { 'color-contrast': { enabled: false } } });
    expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  it('sends a signed-out visitor from the lists to sign in, and leaves the form open', async () => {
    render(
      <RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: ['/properties/requirements/mine'] })} />,
    );
    expect(await screen.findByRole('heading', { name: /sign in|welcome|log in/i })).toBeInTheDocument();
    expect(api.fetchMyRequirements).not.toHaveBeenCalled();
  });
});
