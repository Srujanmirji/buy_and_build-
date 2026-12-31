import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SellerVerificationBadge } from '../components/SellerVerificationBadge';

describe('SellerVerificationBadge', () => {
  it('calls an owner whose ID was checked verified by Buy N Build', () => {
    render(<SellerVerificationBadge listing={{ listedBy: 'owner', postedByVerifiedOwner: true }} />);
    expect(screen.getByText('Verified by Buy N Build')).toBeInTheDocument();
  });

  it('never calls an agent or builder verified, even one our team checked', () => {
    for (const listedBy of ['agent', 'builder'] as const) {
      const { container, unmount } = render(
        <SellerVerificationBadge listing={{ listedBy, postedByApprovedAgent: true, postedByBnbVerifiedAgent: true }} />,
      );
      expect(container).toHaveTextContent('Checked by Buy N Build');
      expect(container.innerHTML).not.toMatch(/verified by|verified agent/i);
      expect(container.querySelector('[title]')).toHaveAttribute('title', 'Our team has checked and approved who posted this listing.');
      unmount();
    }
  });
});
