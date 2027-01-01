import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';

import { ProductCard } from '../components/ProductCard';
import { ProductRow, type ProductRowItem } from '../components/ProductRow';
import { YourListLink } from '../components/YourListLink';
import { readEnquiryList, writeEnquiryList } from '../enquiry-list';
import { clearSession } from '../../../shared/stores/session.store';
import { signInAsAdmin } from '../../../test/sessionTestUtils';

vi.mock('../../../shared/lib/materials-ordering', () => ({ MATERIALS_ORDERING: false }));

const ITEM: ProductRowItem = {
  skuCode: 'CEM-1',
  name: 'UltraTech PPC',
  brand: 'UltraTech',
  category: 'cement',
  unit: 'bag',
  priceRange: { lowPaise: 38500, highPaise: 41000 },
  sellerCount: 3,
  inStock: true,
};

const show = (node: React.ReactNode) => render(<MemoryRouter>{node}</MemoryRouter>);

beforeEach(() => localStorage.clear());
afterEach(() => clearSession());

describe.each([
  ['grid card', ProductCard],
  ['row', ProductRow],
])('the %s while ordering is off', (_, Card) => {
  const card = (over: Partial<ProductRowItem> = {}, sellerId?: string) =>
    show(<Card item={{ ...ITEM, ...over }} onEnquire={() => undefined} sellerId={sellerId} />);

  it('has one button, which adds and then opens the list', async () => {
    const user = userEvent.setup();
    card({}, 'shop-1');
    expect(screen.queryByRole('button', { name: /Enquire/ })).not.toBeInTheDocument();
    const add = screen.getByRole('button', { name: 'Add UltraTech PPC to your list' });
    expect(add).toHaveTextContent('Add to list');
    expect(add).not.toHaveAttribute('aria-pressed');

    await user.click(add);

    const see = screen.getByRole('link', { name: /See your list/ });
    expect(see).toHaveAttribute('href', '/materials/list');
    expect(see).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Added to your list');
    expect(readEnquiryList()).toEqual([{ skuCode: 'CEM-1', quantity: null, sellerId: 'shop-1' }]);
  });

  it('opens the product to choose a size when it stands for several', () => {
    card({ moreOptions: 2 });
    expect(screen.getByRole('link', { name: 'Choose a size of UltraTech PPC' })).toHaveAttribute(
      'href',
      '/materials/CEM-1',
    );
    expect(screen.queryByRole('button', { name: /your list/ })).not.toBeInTheDocument();
  });

  it('adds nothing nobody here sells', () => {
    card({ sellerCount: 0 });
    expect(screen.queryByRole('button', { name: /your list/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enquire/ })).toBeInTheDocument();
  });

  it('says why when the list is full', async () => {
    const user = userEvent.setup();
    writeEnquiryList(
      Array.from({ length: 20 }, (_, n) => ({ skuCode: `SKU-${n}`, quantity: null })),
    );
    card();
    await user.click(screen.getByRole('button', { name: 'Add UltraTech PPC to your list' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Your list is full. It holds 20 products.');
  });

  it('keeps Enquire for an admin, who has the cart', () => {
    signInAsAdmin();
    card();
    expect(screen.getByRole('button', { name: /Enquire/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /your list/ })).not.toBeInTheDocument();
  });
});

describe('the link to your list', () => {
  it('appears with a count once something is on it', () => {
    const empty = show(<YourListLink />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    empty.unmount();

    writeEnquiryList([{ skuCode: 'CEM-1', quantity: null }]);
    show(<YourListLink />);
    expect(screen.getByRole('link', { name: 'Your list (1)' })).toHaveAttribute(
      'href',
      '/materials/list',
    );
  });

  it('is not shown to an admin', () => {
    signInAsAdmin();
    writeEnquiryList([{ skuCode: 'CEM-1', quantity: null }]);
    show(<YourListLink />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
