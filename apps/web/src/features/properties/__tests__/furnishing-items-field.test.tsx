import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DetailsStep } from '../components/post/DetailsStep';
import { EMPTY_DRAFT, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';

const FLAT: OwnerListingDraft = { ...EMPTY_DRAFT, propertyType: 'apartment' };

describe('the furnishing items in the post form', () => {
  it('appear only once the home is furnished', () => {
    render(<DetailsStep draft={{ ...FLAT, furnishing: 'unfurnished' }} errors={{}} update={vi.fn()} />);
    expect(screen.queryByRole('group', { name: /What comes with it/ })).not.toBeInTheDocument();
  });

  it('count up and down, leaving out an item at zero', async () => {
    const user = userEvent.setup();
    const update = vi.fn();
    const { rerender } = render(
      <DetailsStep draft={{ ...FLAT, furnishing: 'semi_furnished' }} errors={{}} update={update} />,
    );

    expect(screen.getByRole('button', { name: 'One fewer fan' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'One more fan' }));
    expect(update).toHaveBeenLastCalledWith({ furnishingItems: { fan: 1 } });

    rerender(
      <DetailsStep draft={{ ...FLAT, furnishing: 'semi_furnished', furnishingItems: { fan: 1, geyser: 2 } }} errors={{}} update={update} />,
    );
    await user.click(screen.getByRole('button', { name: 'One fewer fan' }));
    expect(update).toHaveBeenLastCalledWith({ furnishingItems: { geyser: 2 } });
  });
});
