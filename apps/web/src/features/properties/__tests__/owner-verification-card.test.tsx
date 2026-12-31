import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { OwnerVerificationCard } from '../components/post/OwnerVerificationCard';

describe('the Get verified offer while posting', () => {
  it('says DigiLocker verification is coming, without a button that would fail', () => {
    render(<OwnerVerificationCard />);

    expect(screen.getByRole('heading', { name: /Get verified/ })).toBeInTheDocument();
    expect(screen.getByText(/Coming soon/)).toBeInTheDocument();
    // The words the badge itself uses, so the offer names something the owner will see.
    expect(screen.getByText(/your listings show “Verified by Buy N Build” instead of “Posted by Owner”/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
