import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { ComparePage } from '../routes/ComparePage';
import { CompareButton } from '../components/CompareButton';
import * as search from '../../../shared/api/listings-search.api';
import { COMPARE, readList, writeList } from '../../../shared/lib/browser-lists';

/** Compare is a browser-only list of codes; the page turns them into a table. */
const listing = (code: string, title: string, rent: number): PublicListing => ({
  id: `id-${code}`,
  listingCode: code,
  title,
  purpose: 'rent',
  propertyType: 'apartment',
  localityPublic: 'Unkal',
  city: 'Hubballi',
  state: 'Karnataka',
  bedrooms: 2,
  bathrooms: 2,
  builtUpAreaSqft: 1000,
  monthlyRentPaise: rent,
  isVerified: code === 'A-1',
  isAvailable: true,
  publishedAt: '2026-10-01T00:00:00.000Z',
});

const A = listing('A-1', 'Flat by the lake', 18_000_00);
const B = listing('B-2', 'Flat by the market', 21_000_00);

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(search, 'fetchPublicListing').mockImplementation(async (code) =>
    code === A.listingCode ? A : code === B.listingCode ? B : null,
  );
});
afterEach(() => vi.restoreAllMocks());

const renderCompare = () =>
  render(
    <MemoryRouter>
      <ComparePage />
    </MemoryRouter>,
  );

describe('the compare page', () => {
  test('with nothing picked, says so and points at the search', async () => {
    renderCompare();

    expect(await screen.findByRole('heading', { name: 'Nothing to compare yet.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse properties' })).toHaveAttribute('href', '/properties/search');
    expect(search.fetchPublicListing).not.toHaveBeenCalled();
  });

  test('lines the picked listings up, one column each, with a row per fact', async () => {
    writeList(COMPARE.key, [A.listingCode, B.listingCode]);
    renderCompare();

    const table = within(await screen.findByRole('region', { name: 'Comparison table' }));
    expect(table.getByRole('link', { name: A.title })).toHaveAttribute('href', `/properties/${A.listingCode}`);
    expect(table.getByRole('link', { name: B.title })).toHaveAttribute('href', `/properties/${B.listingCode}`);

    const priceRow = table.getByRole('row', { name: /^Price/ });
    expect(within(priceRow).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      expect.stringContaining('a month'),
      expect.stringContaining('a month'),
    ]);
    const verifiedRow = table.getByRole('row', { name: /^Verified/ });
    expect(within(verifiedRow).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['Yes', 'No']);
  });

  test('a listing taken down since it was picked drops out without breaking the page', async () => {
    writeList(COMPARE.key, [A.listingCode, 'GONE-9']);
    renderCompare();

    const table = within(await screen.findByRole('region', { name: 'Comparison table' }));
    expect(table.getByRole('link', { name: A.title })).toBeInTheDocument();
    expect(table.getAllByRole('columnheader')).toHaveLength(1);
  });

  test('Remove takes one out of the table and out of the saved list', async () => {
    const user = userEvent.setup();
    writeList(COMPARE.key, [A.listingCode, B.listingCode]);
    renderCompare();
    await screen.findByRole('region', { name: 'Comparison table' });

    await user.click(screen.getByRole('button', { name: `Remove ${A.title} from comparison` }));

    await waitFor(() => expect(screen.queryByRole('link', { name: A.title })).not.toBeInTheDocument());
    expect(await screen.findByRole('link', { name: B.title })).toBeInTheDocument();
    expect(readList<string>(COMPARE.key)).toEqual([B.listingCode]);
  });

  test('shows the failure and recovers on retry', async () => {
    const user = userEvent.setup();
    writeList(COMPARE.key, [A.listingCode]);
    vi.mocked(search.fetchPublicListing).mockRejectedValueOnce(new Error('Could not load the listing.'));
    renderCompare();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the listing.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('link', { name: A.title })).toBeInTheDocument();
  });
});

describe('the compare button', () => {
  test('adds and removes a listing, and refuses a fourth with a reason', async () => {
    const user = userEvent.setup();
    render(<CompareButton listingCode="D-4" title="Fourth flat" />);
    const button = await screen.findByRole('button', { name: 'Add to compare: Fourth flat' });
    await waitFor(() => expect(button).toBeEnabled());

    await user.click(button);
    expect(readList<string>(COMPARE.key)).toEqual(['D-4']);
    expect(await screen.findByRole('button', { name: 'Remove from compare: Fourth flat' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Remove from compare: Fourth flat' }));
    expect(readList<string>(COMPARE.key)).toEqual([]);

    act(() => {
      writeList(COMPARE.key, ['A-1', 'B-2', 'C-3']);
    });
    const full = await screen.findByRole('button', { name: 'Add to compare: Fourth flat' });
    expect(full).toBeDisabled();
    expect(full).toHaveTextContent('Compare full');
    expect(full).toHaveAttribute('title', 'You can compare up to 3 properties');
  });
});
