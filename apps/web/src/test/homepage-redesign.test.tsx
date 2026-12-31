import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import type { PublicListing, Sku } from '@buybuild/contracts/types';
import { HeroSection } from '../features/home/components/HeroSection';
import { FeaturedDiscovery } from '../features/home/components/FeaturedDiscovery';
import { MobileHeader } from '../app/layouts/MobileHeader';
import { Header } from '../app/layouts/Header';
import { fetchCatalogue } from '../shared/api/orders.api';
import { searchListings } from '../shared/api/listings-search.api';
import { getCart } from '../shared/stores/cart.store';

// These tests cover the cart and checkout, which are switched off while
// materials take enquiries (shared/lib/materials-ordering.ts). They run with
// ordering on, as it will be when delivery comes back.
vi.mock('../shared/lib/materials-ordering', () => ({ MATERIALS_ORDERING: true }));

vi.mock('../shared/api/orders.api', async () => {
  const { facetsFrom, pagedFrom } = await import('../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return {
    fetchCatalogue,
    fetchCataloguePage: pagedFrom(fetchCatalogue),
    fetchCatalogueFacets: facetsFrom(fetchCatalogue),
  };
});
vi.mock('../shared/api/listings-search.api', () => ({ searchListings: vi.fn() }));

const LISTING: PublicListing = {
  id: '11111111-1111-4111-8111-111111111111',
  listingCode: 'prp-900',
  title: 'Garden apartment',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Gokul Road',
  city: 'Hubballi',
  state: 'KARNATAKA',
  salePricePaise: 850000000,
  builtUpAreaSqft: 1450,
  bedrooms: 3,
  isVerified: false,
  isAvailable: true,
  coverImageUrl: null,
  publishedAt: null,
};
const CEMENT: Sku = {
  id: '22222222-2222-4222-8222-222222222222',
  offerId: 'offer-cement',
  skuCode: 'mat-101',
  name: 'Structural cement',
  category: 'cement',
  categoryName: 'Cement',
  brand: 'local-cement',
  brandName: 'Local Cement',
  specification: '50kg bag',
  pricePaise: 38000,
  unit: 'bag',
  gstRateBp: 1800,
  inStock: true,
  minOrderQty: 5,
  isQrVerified: false,
  ratingCount: 0,
  imageUrl: null,
};

function LocationEcho() {
  const location = useLocation();
  return (
    <output data-testid="current-url">
      {location.pathname}
      {location.search}
    </output>
  );
}
function renderSearch(url = '/') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <HeroSection />
      <LocationEcho />
    </MemoryRouter>,
  );
}
function renderDiscovery() {
  return render(
    <MemoryRouter>
      <FeaturedDiscovery />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  vi.mocked(fetchCatalogue).mockResolvedValue([]);
  vi.mocked(searchListings).mockResolvedValue({ items: [], total: 0 });
});

describe('Redesigned homepage behavior', () => {
  it('restores search from the URL and submits the parameter the materials page reads', async () => {
    const user = userEvent.setup();
    renderSearch('/?marketplace=materials&q=cement');
    expect(screen.getByRole('tab', { name: 'Materials' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('What are you looking for?')).toHaveValue('cement');
    await user.click(screen.getByRole('button', { name: /^Search$/ }));
    expect(screen.getByTestId('current-url')).toHaveTextContent('/materials?search=cement');
  });

  it('supports arrow-key tabs and sends services search plus the active city', async () => {
    const user = userEvent.setup();
    renderSearch();
    screen.getByRole('tab', { name: /^Properties$/ }).focus();
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Services' })).toHaveFocus();
    await user.type(screen.getByLabelText('What are you looking for?'), 'plumber');
    await user.click(screen.getByRole('button', { name: /^Search$/ }));
    expect(screen.getByTestId('current-url')).toHaveTextContent('/services?q=plumber&city=Hubballi');
  });

  it('features real listings, and keeps their images and prices', async () => {
    const items = Array.from({ length: 4 }, (_, index) => ({
      ...LISTING,
      id: `listing-${index}`,
      listingCode: `prp-${index}`,
      title: `Listed property ${index}`,
      coverImageUrl: `/listing-${index}.jpg`,
    }));
    vi.mocked(searchListings).mockResolvedValue({ items, total: 4 });
    renderDiscovery();
    const section = screen.getByRole('region', { name: 'Featured Properties' });
    await within(section).findByRole('heading', { name: items[3]!.title });
    expect(within(section).getAllByRole('article')).toHaveLength(4);
    expect(within(section).getByRole('img', { name: items[0]!.title })).toHaveAttribute(
      'src',
      '/listing-0.jpg',
    );
    expect(within(section).getAllByText('₹85 L')).toHaveLength(4);
    // Real listings link to their own pages.
    expect(within(section).getByRole('link', { name: 'Listed property 0' })).toHaveAttribute(
      'href',
      '/properties/prp-0',
    );
  });

  it('says more properties are on the way when nothing is listed, and invents none', async () => {
    renderDiscovery();
    const section = screen.getByRole('region', { name: 'Featured Properties' });

    await within(section).findByRole('heading', { name: 'More properties are on the way.' });
    expect(within(section).getByRole('link', { name: 'Browse properties' })).toHaveAttribute(
      'href',
      '/properties',
    );
    expect(within(section).queryByRole('article')).not.toBeInTheDocument();
    expect(within(section).queryByText(/Sample listing/)).not.toBeInTheDocument();
  });

  it('shows the first approved listing even without a photo, linked to its own page', async () => {
    vi.mocked(searchListings).mockResolvedValue({ items: [LISTING], total: 1 });
    renderDiscovery();
    const section = screen.getByRole('region', { name: 'Featured Properties' });

    expect(await within(section).findByRole('link', { name: LISTING.title })).toHaveAttribute(
      'href',
      '/properties/prp-900',
    );
    expect(within(section).getAllByRole('article')).toHaveLength(1);
    expect(within(section).getByText('Photo not provided')).toBeInTheDocument();
  });

  it('shows up to four listings, the ones with a photo first', async () => {
    const listing = (title: string, coverImageUrl: string | null) => ({
      ...LISTING,
      id: title,
      listingCode: title,
      title,
      coverImageUrl,
    });
    const items = [
      listing('bare-0', null),
      listing('photo-0', '/photo-0.jpg'),
      listing('photo-1', '/photo-1.jpg'),
      listing('bare-1', null),
      listing('photo-2', '/photo-2.jpg'),
    ];
    vi.mocked(searchListings).mockResolvedValue({ items, total: 5 });
    renderDiscovery();
    const section = screen.getByRole('region', { name: 'Featured Properties' });

    await within(section).findByRole('heading', { name: 'photo-0' });
    expect(
      within(section)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(['photo-0', 'photo-1', 'photo-2', 'bare-0']);
  });

  it('offers the real service categories, with no rating anybody made up', () => {
    renderDiscovery();
    const section = screen.getByRole('region', { name: 'Trusted Local Services' });

    expect(within(section).getByRole('link', { name: /Architects/ })).toHaveAttribute(
      'href',
      '/services?category=Architects',
    );
    for (const label of ['Contractors', 'Electricians', 'Plumbers']) {
      expect(within(section).getByRole('link', { name: new RegExp(label) })).toBeInTheDocument();
    }
    // Nobody can review a business yet, so any rating here would be invented.
    expect(within(section).queryByText(/reviews?\)/)).not.toBeInTheDocument();
    expect(within(section).queryByText(/\/ 5/)).not.toBeInTheDocument();
  });

  it('shows the material price with GST, and no crossed-out MRP below it', async () => {
    // ₹380 + 18% is ₹448.40, so an MRP of ₹420 is no discount at all.
    vi.mocked(fetchCatalogue).mockResolvedValue([{ ...CEMENT, mrpPaise: 42000 }]);
    renderDiscovery();
    expect(await screen.findByText('₹448.40')).toBeInTheDocument();
    expect(screen.queryByText('₹420')).toBeNull();
    expect(screen.queryByText('₹380')).toBeNull();
  });

  it('crosses out the MRP when it is above the price with GST', async () => {
    vi.mocked(fetchCatalogue).mockResolvedValue([{ ...CEMENT, mrpPaise: 50000 }]);
    renderDiscovery();
    const mrp = await screen.findByText('MRP ₹500');
    expect(mrp.tagName).toBe('DEL');
    expect(screen.getByText('₹448.40')).toBeInTheDocument();
  });

  it('settles each list independently and recovers a failed section', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchCatalogue)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([CEMENT]);
    renderDiscovery();
    expect(screen.getByRole('status', { name: 'Loading materials' })).toBeInTheDocument();
    expect(await screen.findByText('We couldn’t load materials.')).toBeInTheDocument();
    // An empty listings result is not an outage.
    expect(
      await screen.findByRole('heading', { name: 'More properties are on the way.' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: CEMENT.name })).toBeInTheDocument();
    expect(vi.mocked(searchListings)).toHaveBeenCalledTimes(1);
  });

  it('shows an outage as an outage, not as an empty catalogue', async () => {
    vi.mocked(searchListings).mockRejectedValue(new Error('offline'));
    renderDiscovery();

    expect(await screen.findByText('We couldn’t load properties.')).toBeInTheDocument();
    expect(screen.queryByText('More properties are on the way.')).not.toBeInTheDocument();
  });

  it('adds the real seller offer in minimum order quantities to the shared cart', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchCatalogue).mockResolvedValue([
      CEMENT,
      { ...CEMENT, id: 'enquiry', offerId: null, pricePaise: null, name: 'Enquiry only' },
    ]);
    renderDiscovery();
    await user.click(await screen.findByRole('button', { name: 'Add to Cart' }));
    expect(getCart()).toMatchObject([
      { sku: { id: 'mat-101', offerId: 'offer-cement', pricePaise: 38000 }, quantity: 5 },
    ]);
    expect(screen.getByRole('link', { name: 'View cart' })).toHaveAttribute('href', '/checkout');
    await user.click(screen.getByRole('button', { name: 'Add more · 5 in cart' }));
    expect(getCart()[0]?.quantity).toBe(10);
    expect(screen.queryByText('Enquiry only')).not.toBeInTheDocument();
    expect(screen.queryByText(/reviews/)).not.toBeInTheDocument();
  });

  it('shows a product several sellers stock once, not once per seller', async () => {
    vi.mocked(fetchCatalogue).mockResolvedValue([
      CEMENT,
      { ...CEMENT, offerId: 'offer-second-seller' },
      { ...CEMENT, id: 'uuid-steel', skuCode: 'steel-1', offerId: 'offer-steel', name: 'TMT bar' },
    ]);
    renderDiscovery();
    expect(await screen.findByRole('heading', { name: 'TMT bar' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: CEMENT.name })).toHaveLength(1);
  });

  it('does not put an out-of-stock offer in the cart', async () => {
    vi.mocked(fetchCatalogue).mockResolvedValue([{ ...CEMENT, inStock: false }]);
    renderDiscovery();
    expect(await screen.findByRole('button', { name: 'Currently unavailable' })).toBeDisabled();
    expect(getCart()).toEqual([]);
  });

  it('puts no contact number on a homepage card — that is on the listing page', async () => {
    const items = Array.from({ length: 4 }, (_, index) => ({
      ...LISTING,
      id: `listing-${index}`,
      listingCode: `prp-${index}`,
      title: `Listed property ${index}`,
      coverImageUrl: `/listing-${index}.jpg`,
    }));
    vi.mocked(searchListings).mockResolvedValue({ items, total: 4 });
    const { container } = renderDiscovery();

    await screen.findByRole('heading', { name: 'Listed property 0' });
    expect(screen.queryByRole('button', { name: 'Reveal Contact Number' })).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\+91\s?9\d{4}\s?\d{5}/);
  });

  it('opens mobile seller navigation and returns focus to its trigger on Escape', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <MobileHeader />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    const nav = screen.getByRole('navigation', { name: 'Mobile main navigation' });
    await user.click(within(nav).getByText('List my business or service'));
    const sellerLink = within(nav).getByRole('link', { name: 'Become a Seller' });
    expect(sellerLink).toHaveAttribute('href', '/seller');
    sellerLink.focus();
    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('navigation', { name: 'Mobile main navigation' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveFocus();
  });
  it('closes an open desktop property menu when its trigger is clicked', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );
    const trigger = screen.getByRole('button', { name: 'Browse property categories' });
    await user.hover(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    // Pointing opened it, so the first click has nothing left to do.
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});
