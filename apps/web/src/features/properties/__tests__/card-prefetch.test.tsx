import { expect, test } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { PropertyCard } from '../components/PropertyCard';
import { PropertyListCard } from '../components/PropertyListCard';

const listing = {
  listingCode: 'BB-1',
  title: 'Two bed flat',
  purpose: 'sale',
  propertyType: 'apartment',
  salePricePaise: 500000000,
  city: 'Hubballi',
  localityPublic: 'Vidyanagar',
} as PublicListing;

/** The listing page's data, asked for ahead of the click. */
const asked = () => document.querySelectorAll('link[rel="prefetch"][href*="/properties/BB-1"]').length;

test.each([
  ['card', PropertyCard],
  ['row', PropertyListCard],
])('the listing page is fetched when its %s is focused, not before', async (_name, Card) => {
  const Stub = createRoutesStub([
    { path: '/', Component: () => <Card listing={listing} /> },
    { path: '/properties/:propertySlug', loader: () => null, Component: () => null },
  ]);
  render(<Stub />);

  const title = await screen.findByRole('link', { name: 'Two bed flat' });
  expect(asked()).toBe(0);
  fireEvent.focus(title);

  await waitFor(() => expect(asked()).toBeGreaterThan(0));
});
