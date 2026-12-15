import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import * as listingsApi from '../api/listings.api';
import { ListingEditor } from '../components/ListingEditor';

const LISTING = {
  id: 'l-1',
  listingCode: 'PROP-2026-1',
  title: 'Office in Vidyagiri',
  purpose: 'rent',
  propertyType: 'commercial_office',
  status: 'published',
  monthlyRentPaise: 15_000_00,
} as Listing;

afterEach(() => vi.restoreAllMocks());

describe('deleting a listing', () => {
  test('asks first, then deletes and tells the list', async () => {
    const user = userEvent.setup();
    const remove = vi.spyOn(listingsApi, 'deleteListing').mockResolvedValue();
    const onDeleted = vi.fn();
    render(<MemoryRouter><ListingEditor listing={LISTING} onChanged={() => {}} onDeleted={onDeleted} /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('cannot be recovered');
    expect(remove).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete permanently' }));
    expect(remove).toHaveBeenCalledWith('l-1');
    expect(onDeleted).toHaveBeenCalled();
  });

  test('cancel keeps it, and a failure says so', async () => {
    const user = userEvent.setup();
    const remove = vi
      .spyOn(listingsApi, 'deleteListing')
      .mockRejectedValue(new Error('Could not delete this listing.'));
    const onDeleted = vi.fn();
    render(<MemoryRouter><ListingEditor listing={LISTING} onChanged={() => {}} onDeleted={onDeleted} /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Delete permanently' }));
    expect(await screen.findByText('Could not delete this listing.')).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  test('no Delete where the page does not offer it', () => {
    render(<MemoryRouter><ListingEditor listing={LISTING} onChanged={() => {}} /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });
});
