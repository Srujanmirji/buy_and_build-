import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import type { PublicListing, PublicProvider, Sku } from '@buybuild/contracts/types';
import { HeroSection } from '../features/home/components/HeroSection';
import { FeaturedDiscovery } from '../features/home/components/FeaturedDiscovery';
import { MobileHeader } from '../app/MobileHeader';
import { Header } from '../app/Header';
import { fetchCatalogue } from '../features/orders/orders.api';
import { searchListings } from '../features/properties/listings.search';
import { searchProviders } from '../features/services/providers.search';
import { revealContact } from '../lib/reveals.api';
import { getCart } from '../lib/cartStore';

vi.mock('../features/orders/orders.api', () => ({ fetchCatalogue: vi.fn() }));
vi.mock('../features/properties/listings.search', () => ({ searchListings: vi.fn() }));
vi.mock('../features/services/providers.search', () => ({ searchProviders: vi.fn() }));
vi.mock('../lib/reveals.api', () => ({ revealContact: vi.fn() }));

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
  vi.mocked(searchProviders).mockResolvedValue({ items: [], total: 0 });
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
    expect(screen.getByTestId('current-url')).toHaveTextContent('/services?q=plumber&city=Dharwad');
  });

  it('requests four real properties and keeps their supplied images and prices', async () => {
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
    expect(searchListings).toHaveBeenCalledWith({ limit: 4 });
    expect(within(section).getAllByRole('article')).toHaveLength(4);
    expect(within(section).getByRole('img', { name: items[0]!.title })).toHaveAttribute(
      'src',
      '/listing-0.jpg',
    );
    expect(within(section).getAllByText('₹85 L')).toHaveLength(4);
  });

  it('shows supplied provider ratings and labels category imagery as illustrative', async () => {
    const provider: PublicProvider = {
      id: 'provider-id',
      listingCode: 'srv-1',
      businessName: 'Listed contractor',
      category: 'contractors',
      locality: 'Gokul Road',
      city: 'Hubballi',
      experienceYears: 5,
      projectsCompleted: 10,
      ratingCount: 2,
      averageRating: 4.5,
      isVerified: false,
    };
    vi.mocked(searchProviders).mockResolvedValue({ items: [provider], total: 1 });
    renderDiscovery();
    const section = screen.getByRole('region', { name: 'Trusted Local Services' });
    await within(section).findByRole('heading', { name: provider.businessName });
    expect(within(section).getByText('Service illustration')).toBeInTheDocument();
    expect(
      within(section).getByRole('img', { name: 'Contractor service illustration' }),
    ).toBeInTheDocument();
    expect(within(section).getByText(/4.5 \/ 5/)).toBeInTheDocument();
    expect(within(section).getByText('(2 reviews)')).toBeInTheDocument();
    expect(within(section).queryByText('Verified')).not.toBeInTheDocument();
  });

  it('shows a crossed-out material price only when the real MRP is higher', async () => {
    vi.mocked(fetchCatalogue).mockResolvedValue([{ ...CEMENT, mrpPaise: 42000 }]);
    renderDiscovery();
    const price = await screen.findByText('₹420');
    expect(price.tagName).toBe('DEL');
    expect(screen.getByText('₹380')).toBeInTheDocument();
  });

  it('settles each list independently and recovers a failed section', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchCatalogue)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([CEMENT]);
    renderDiscovery();
    expect(screen.getByRole('status', { name: 'Loading materials' })).toBeInTheDocument();
    expect(await screen.findByText('We couldn’t load materials.')).toBeInTheDocument();
    expect(await screen.findByText('More properties are on the way.')).toBeInTheDocument();
    expect(await screen.findByText('More services are on the way.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: CEMENT.name })).toBeInTheDocument();
    expect(vi.mocked(searchListings)).toHaveBeenCalledTimes(1);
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

  it('does not put an out-of-stock offer in the cart', async () => {
    vi.mocked(fetchCatalogue).mockResolvedValue([{ ...CEMENT, inStock: false }]);
    renderDiscovery();
    expect(await screen.findByRole('button', { name: 'Currently unavailable' })).toBeDisabled();
    expect(getCart()).toEqual([]);
  });

  it('keeps a contact absent until the authenticated reveal succeeds and prevents duplicate reveals', async () => {
    const user = userEvent.setup();
    vi.mocked(searchListings).mockResolvedValue({ items: [LISTING], total: 1 });
    let complete: (value: Awaited<ReturnType<typeof revealContact>>) => void = () => {};
    vi.mocked(revealContact).mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    const { container } = renderDiscovery();
    const reveal = await screen.findByRole('button', { name: 'Reveal Contact Number' });
    expect(container.innerHTML).not.toContain('+919812345678');
    expect(screen.queryByText('Verified')).not.toBeInTheDocument();
    await user.click(reveal);
    expect(screen.getByRole('button', { name: 'Revealing contact…' })).toBeDisabled();
    complete({
      subjectType: 'listing',
      subjectCode: LISTING.listingCode,
      name: LISTING.title,
      phone: '+919812345678',
      revealsRemaining: 4,
      wasAlreadyRevealed: false,
    });
    expect(await screen.findByRole('link', { name: /Call .*919812345678/ })).toHaveAttribute(
      'href',
      'tel:+919812345678',
    );
    expect(vi.mocked(revealContact)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(revealContact)).toHaveBeenCalledWith('listing', LISTING.listingCode);
  });

  it('redirects a signed-out contact request to sign in without disclosing a number', async () => {
    const user = userEvent.setup();
    vi.mocked(searchListings).mockResolvedValue({ items: [LISTING], total: 1 });
    vi.mocked(revealContact).mockRejectedValue(new Error('Sign in to continue'));
    render(
      <MemoryRouter>
        <FeaturedDiscovery />
        <LocationEcho />
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('button', { name: 'Reveal Contact Number' }));
    await waitFor(() =>
      expect(screen.getByTestId('current-url')).toHaveTextContent('/auth?redirect=%2F'),
    );
    expect(screen.queryByRole('link', { name: /Call / })).not.toBeInTheDocument();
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
    expect(within(nav).getByRole('link', { name: 'Become a Seller' })).toHaveAttribute(
      'href',
      '/seller',
    );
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
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});
