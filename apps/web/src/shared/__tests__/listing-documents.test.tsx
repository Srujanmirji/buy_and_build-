import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ListingDocument } from '@buybuild/contracts/types';
import * as api from '../api/listings.api';
import { ListingDocuments } from '../components/ListingDocuments';

const PAPER = new File(['x'], 'deed.pdf', { type: 'application/pdf' });
const STORED = {
  id: 'doc-1',
  kind: 'ownership_proof',
  fileName: 'deed.pdf',
  uploadedAt: '2026-11-03T10:00:00.000Z',
} as ListingDocument;

afterEach(() => vi.restoreAllMocks());

const pick = async () => {
  const user = userEvent.setup();
  render(<ListingDocuments listingId="listing-1" />);
  await user.upload(screen.getByLabelText('Proof of ownership'), PAPER);
  return user;
};

describe('sending a paper', () => {
  test('can be cancelled, and says so once the list shows it did not arrive', async () => {
    vi.spyOn(api, 'fetchMyListingDocuments').mockResolvedValue([]);
    vi.spyOn(api, 'uploadListingDocument').mockImplementation(
      (_id, _kind, _file, signal) =>
        new Promise((_resolve, reject) =>
          signal?.addEventListener('abort', () => reject(new Error('aborted'))),
        ),
    );

    const user = await pick();
    await user.click(await screen.findByRole('button', { name: 'Cancel upload' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Checking whether it was sent…'),
    );

    expect(
      await screen.findByText('Upload cancelled.', undefined, { timeout: 4000 }),
    ).toBeInTheDocument();
    // The field can take focus only once it is enabled, a moment after the message.
    await waitFor(() => expect(screen.getByLabelText('Proof of ownership')).toHaveFocus());
    expect(screen.getByLabelText('Proof of ownership')).toHaveAccessibleDescription(
      'Upload cancelled.',
    );
    // The list is asked twice, two seconds apart.
  }, 15_000);

  test('offers to send the same file again after a failure', async () => {
    vi.spyOn(api, 'fetchMyListingDocuments').mockResolvedValue([]);
    const send = vi
      .spyOn(api, 'uploadListingDocument')
      .mockRejectedValueOnce(new Error('Could not upload that file.'))
      .mockResolvedValue(STORED);

    const user = await pick();
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(send).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole('link', { name: 'deed.pdf' })).toBeInTheDocument();
  });
});
