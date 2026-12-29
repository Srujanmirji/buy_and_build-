import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ListingVerification } from '../components/ListingVerification';

it('says why a listing cannot be marked verified yet', () => {
  render(<ListingVerification listingId="listing-1" isVerified={false} />);

  expect(screen.getByRole('button', { name: 'Mark as verified' })).toHaveAccessibleDescription(
    'Check the documents first.',
  );
});
