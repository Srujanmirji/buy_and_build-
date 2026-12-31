import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { PlaceSummary, PublicListing } from '@buybuild/contracts/types';
import { PublicListingDetail } from '../components/PublicListingDetail';
import { PropertyDetailPage } from '../routes/PropertyDetailPage';

// A Maps key is set; the script itself never loads in a test.
vi.mock('../../../shared/api/google-maps.api', () => ({
  isMapPickerAvailable: () => true,
  loadGoogleMaps: () => new Promise(() => {}),
  staticMapUrl: () => 'https://maps.googleapis.com/maps/api/staticmap?test',
}));

/**
 * Everything the poster told us reaches the page: every photo, and the
 * details a buyer checks after price and size.
 */
const FLAT: PublicListing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-000001',
  title: '2 BHK in Unkal',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Unkal',
  city: 'Hubballi',
  state: 'Karnataka',
  bedrooms: 2,
  bathrooms: 2,
  builtUpAreaSqft: 1260,
  carpetAreaSqft: 980,
  propertyFloor: 2,
  totalFloors: 4,
  facing: 'south_east',
  amenities: ['power_backup', 'lift'],
  salePricePaise: 95_00_000_00,
  isPriceNegotiable: true,
  isVerified: false,
  isAvailable: true,
  publishedAt: '2026-10-01T00:00:00.000Z',
  photos: [
    { id: 'p1', url: '/photos/1.jpg', isCover: true, kind: 'photo' as const, tag: null },
    { id: 'p2', url: '/photos/2.jpg', isCover: false, kind: 'photo' as const, tag: null },
    { id: 'p3', url: '/photos/3.jpg', isCover: false, kind: 'photo' as const, tag: null },
  ],
};

function renderPage(listing: PublicListing) {
  return render(
    <MemoryRouter>
      <PublicListingDetail listing={listing} />
    </MemoryRouter>,
  );
}

it('the locality line names the city once', () => {
  const { container, unmount } = renderPage({ ...FLAT, pincode: '580031' });
  expect(container.querySelector('.property-locality-name')).toHaveTextContent('Unkal, Hubballi – 580031');
  unmount();
  const own = renderPage({ ...FLAT, localityPublic: 'Hubballi Unkal' }).container;
  expect(own.querySelector('.property-locality-name')).toHaveTextContent(/^Hubballi Unkal$/);
});

it('keeps the band about listing a property out of the contact card’s columns', () => {
  renderPage(FLAT);
  // The card is pinned within its own columns, so anything inside them can end up under it.
  const columns = screen.getByRole('complementary', { name: 'Contact' }).parentElement;
  const band = screen.getByRole('complementary', { name: 'List your property' });
  expect(columns).not.toContainElement(band);
  expect(within(band).getByRole('link', { name: 'Post your property' })).toHaveAttribute('href', '/properties/post');
});

describe('the listing gallery', () => {
  const openViewer = async (user: ReturnType<typeof userEvent.setup>) => {
    // The phone strip and the wide-screen mosaic both open it; either will do.
    const [cover] = screen.getAllByRole('button', { name: 'Open 2 BHK in Unkal, photo 1 of 3' });
    await user.click(cover);
    return within(screen.getByRole('dialog', { name: '2 BHK in Unkal, photos' }));
  };

  it('steps through every photo, wrapping at the ends', async () => {
    const user = userEvent.setup();
    renderPage(FLAT);
    const viewer = await openViewer(user);

    expect(viewer.getByRole('img', { name: '2 BHK in Unkal, photo 1 of 3' })).toHaveAttribute('src', '/photos/1.jpg');

    await user.click(viewer.getByRole('button', { name: 'Next photo' }));
    expect(viewer.getByRole('img', { name: '2 BHK in Unkal, photo 2 of 3' })).toHaveAttribute('src', '/photos/2.jpg');

    await user.click(viewer.getByRole('button', { name: 'Previous photo' }));
    await user.click(viewer.getByRole('button', { name: 'Previous photo' }));
    expect(viewer.getByRole('img', { name: '2 BHK in Unkal, photo 3 of 3' })).toBeInTheDocument();
  });

  it('jumps to a photo from its thumbnail', async () => {
    const user = userEvent.setup();
    renderPage(FLAT);
    const viewer = await openViewer(user);

    await user.click(viewer.getByRole('button', { name: 'Show photo 2' }));

    expect(viewer.getByRole('button', { name: 'Show photo 2' })).toHaveAttribute('aria-current', 'true');
    expect(viewer.getByRole('img', { name: '2 BHK in Unkal, photo 2 of 3' })).toBeInTheDocument();
  });

  it('counts the photos it has no room to show', () => {
    const photos = Array.from({ length: 8 }, (_, at) => ({ id: `p${at}`, url: `/photos/${at}.jpg`, isCover: at === 0, kind: 'photo' as const, tag: null }));
    renderPage({ ...FLAT, photos });

    expect(screen.getByText('+3 photos')).toBeInTheDocument();
  });

  it('names what a photo shows when the poster said', () => {
    renderPage({ ...FLAT, photos: [FLAT.photos![0]!, { ...FLAT.photos![1]!, tag: 'bedroom' }] });

    expect(screen.getAllByRole('button', { name: 'Open Bedroom — 2 BHK in Unkal, photo 2 of 2' }).length).toBeGreaterThan(0);
  });

  it('offers no stepping for a single photo', () => {
    renderPage({ ...FLAT, photos: [{ id: 'p1', url: '/photos/1.jpg', isCover: true, kind: 'photo' as const, tag: null }] });

    expect(screen.queryByRole('button', { name: 'Next photo', hidden: true })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Open 2 BHK in Unkal, photo 1 of 1' }).length).toBeGreaterThan(0);
  });
});

describe('the listing details', () => {
  it('shows the details the poster gave', () => {
    renderPage(FLAT);

    const details = within(screen.getByRole('region', { name: 'Property information' }));
    expect(details.getByText('Carpet area')).toBeInTheDocument();
    expect(details.getByText('2nd of 4')).toBeInTheDocument();
    expect(details.getByText('South east')).toBeInTheDocument();

    const amenities = within(screen.getByRole('region', { name: 'Amenities' }));
    expect(amenities.getByText('Power backup')).toBeInTheDocument();
    expect(amenities.getByText('Lift')).toBeInTheDocument();

    expect(screen.getByText('Negotiable')).toBeInTheDocument();
  });

  it('leaves out sections, and their tabs, it has nothing for', () => {
    renderPage({ ...FLAT, carpetAreaSqft: null, propertyFloor: null, facing: null, amenities: [] });

    expect(screen.queryByRole('region', { name: 'Amenities' })).not.toBeInTheDocument();
    const tabs = within(screen.getByRole('navigation', { name: 'Sections' }));
    expect(tabs.queryByRole('link', { name: 'Amenities' })).not.toBeInTheDocument();
    expect(tabs.queryByRole('link', { name: 'House rules' })).not.toBeInTheDocument();
  });

  it('shows the floor plans, each opening full size, and links the video walkthrough', () => {
    renderPage({
      ...FLAT,
      floorPlans: [{ id: 'f1', url: '/plans/1.png', isCover: false, kind: 'floor_plan', tag: null }],
      videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    });

    const plans = within(screen.getByRole('region', { name: 'Floor plans' }));
    expect(plans.getByRole('img', { name: '2 BHK in Unkal, floor plan 1' })).toHaveAttribute('src', '/plans/1.png');
    expect(plans.getByRole('link')).toHaveAttribute('href', '/plans/1.png');
    const tabs = within(screen.getByRole('navigation', { name: 'Sections' }));
    expect(tabs.getByRole('link', { name: 'Floor plans' })).toHaveAttribute('href', '#floor-plans');

    const video = screen.getByRole('link', { name: /Video walkthrough/ });
    expect(video).toHaveAttribute('href', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(video).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('has no floor plans section or video link when there are none', () => {
    renderPage(FLAT);

    expect(screen.queryByRole('region', { name: 'Floor plans' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Video walkthrough/ })).not.toBeInTheDocument();
  });

  it('pins the property where its poster pinned it, and links to it in Google Maps', () => {
    renderPage({ ...FLAT, latitude: 15.458912, longitude: 75.007846 });

    // A still preview first; the moving map loads when it is tapped.
    expect(screen.getByRole('button', { name: /^Show an interactive map of where the property is/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=15.458912%2C75.007846',
    );
  });

  it('compares a rental with the median rent of its locality', () => {
    const locality: PlaceSummary = {
      city: 'Hubballi',
      citySlug: 'hubballi',
      locality: 'Unkal',
      localitySlug: 'unkal',
      total: 7,
      saleCount: 2,
      rentCount: 5,
      medianPricePerSqftPaise: null,
      medianMonthlyRentPaise: 20_000_00,
      listings: [],
      localities: [],
    };
    render(
      <MemoryRouter>
        <PublicListingDetail listing={{ ...FLAT, purpose: 'rent', monthlyRentPaise: 17_000_00 }} locality={locality} />
      </MemoryRouter>,
    );

    const insights = within(screen.getByRole('region', { name: 'Locality insights: Unkal' }));
    expect(insights.getByText('15% below the median')).toBeInTheDocument();
    expect(insights.getByText(/Across the 5 rentals listed in Unkal now/)).toBeInTheDocument();
    expect(insights.getByRole('link', { name: 'See all properties in Unkal' })).toHaveAttribute(
      'href',
      '/properties/in/hubballi/unkal',
    );
  });

  it('leaves out insights for a locality with too few listings', () => {
    renderPage(FLAT);

    expect(screen.queryByRole('region', { name: /Locality insights/ })).not.toBeInTheDocument();
  });

  it('draws no map when the poster gave no location', () => {
    renderPage(FLAT);

    expect(screen.queryByRole('region', { name: /Map of the area/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /on Google Maps$/ })).toBeInTheDocument();
  });

  it('lists what comes with a furnished home, with counts', () => {
    renderPage({ ...FLAT, furnishing: 'semi_furnished', furnishingItems: { geyser: 1, fan: 3 } });

    const furnishing = within(screen.getByRole('region', { name: 'Furnishing details' }));
    expect(furnishing.getByText('Fan × 3')).toBeInTheDocument();
    expect(furnishing.getByText('Geyser')).toBeInTheDocument();
    expect(furnishing.queryByText(/has not listed the items/)).not.toBeInTheDocument();
  });

  it('shows the type the way the post form names it', () => {
    renderPage({ ...FLAT, propertyType: 'villa' });

    expect(screen.getByText('Independent house / Villa')).toBeInTheDocument();
  });

  it('shows the rules of a rental as allowed and not allowed', () => {
    renderPage({ ...FLAT, purpose: 'rent', monthlyRentPaise: 5_000_00, petsAllowed: false, nonVegAllowed: true });

    const rules = within(screen.getByRole('region', { name: 'House rules' }));
    expect(rules.getByText('No pets')).toBeInTheDocument();
    expect(rules.getByText('Non-veg allowed')).toBeInTheDocument();
  });

  it('names the seller as the API gives it, with when they joined, and no number', () => {
    renderPage({ ...FLAT, sellerName: 'Ramesh K.', sellerSince: '2026-08-18T05:22:13.787Z' });

    const contact = within(screen.getByRole('region', { name: 'Contact the owner' }));
    expect(contact.getByText('Ramesh K.')).toBeInTheDocument();
    expect(contact.getByText('Member since Aug 2026')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\d{5}\s?\d{5}/);
  });

  it('names no seller and prints no number', () => {
    renderPage(FLAT);

    const contact = within(screen.getByRole('region', { name: 'Contact the owner' }));
    expect(contact.getByText('Owner')).toBeInTheDocument();
    expect(contact.queryByRole('link', { name: /^\+?\d/ })).not.toBeInTheDocument();
  });

  it('measures and prices a plot by its plot area, with no rooms', () => {
    renderPage({
      ...FLAT,
      propertyType: 'plot',
      bedrooms: null,
      bathrooms: null,
      builtUpAreaSqft: null,
      carpetAreaSqft: null,
      plotAreaSqft: 2000,
      salePricePaise: 1_00_00_000_00,
    });

    expect(screen.getByText('Plot area')).toBeInTheDocument();
    expect(screen.queryByText('Bedrooms')).not.toBeInTheDocument();
    // ₹1 Cr over 2,000 sq ft.
    expect(screen.getByText('₹5,000')).toBeInTheDocument();
  });
});

describe('similar properties', () => {
  const OTHER: PublicListing = { ...FLAT, id: 'uuid-2', listingCode: 'PROP-2026-000002', title: '3 BHK by the park' };

  it('shows each one as a card linking to its page', () => {
    render(
      <MemoryRouter>
        <PublicListingDetail listing={FLAT} similar={[OTHER]} />
      </MemoryRouter>,
    );

    const section = within(screen.getByRole('region', { name: 'Similar listings in Hubballi' }));
    expect(section.getByRole('link', { name: '3 BHK by the park' })).toHaveAttribute(
      'href',
      '/properties/PROP-2026-000002',
    );
  });

  it('leaves the section out when there is nothing alike', () => {
    renderPage(FLAT);

    expect(screen.queryByRole('region', { name: 'Similar listings in Hubballi' })).not.toBeInTheDocument();
  });

  it('offers what is still available when this one has sold', () => {
    render(
      <MemoryRouter>
        <PublicListingDetail listing={{ ...FLAT, isAvailable: false }} similar={[OTHER]} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('region', { name: 'Still available nearby' })).toBeInTheDocument();
  });
});

describe('the voice-over', () => {
  it('plays the poster\'s voice-over, labelled, and fetches nothing until asked', () => {
    const { container } = renderPage({
      ...FLAT,
      voiceOver: { id: 'v1', url: '/v1/listings/videos/v1', contentType: 'audio/mp4' },
    });
    const player = container.querySelector('audio');
    expect(player).not.toBeNull();
    expect(player).toHaveAttribute('controls');
    expect(player).toHaveAttribute('preload', 'none');
    expect(player).toHaveAccessibleName('Hear the owner describe this property');
    expect(player?.querySelector('source')).toHaveAttribute('src', '/v1/listings/videos/v1');
  });

  it('shows no player when there is no voice-over', () => {
    const { container } = renderPage({ ...FLAT, voiceOver: null });
    expect(container.querySelector('audio')).toBeNull();
  });
});

it('opening another listing on the same route starts its page fresh', () => {
  const voiced = (code: string): PublicListing => ({
    ...FLAT,
    listingCode: code,
    voiceOver: { id: code, url: `/voice/${code}.mp3`, contentType: 'audio/mpeg' },
  });
  const page = (code: string) => (
    <MemoryRouter>
      <PropertyDetailPage
        loaderData={{ listing: voiced(code), unavailable: null, similar: [], place: null, canonicalUrl: '' }}
      />
    </MemoryRouter>
  );
  const { container, rerender } = render(page('PROP-2026-000001'));
  const first = container.querySelector('audio');

  rerender(page('PROP-2026-000002'));

  // A kept <audio> element would go on playing the last listing's file.
  expect(first).not.toBeNull();
  expect(container.querySelector('audio')).not.toBe(first);
});
