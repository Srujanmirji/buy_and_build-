import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { router } from '../routes/router';
import { PROPERTY_LISTINGS } from '../features/properties/fixtures';
import { navigationContent } from '../features/properties/property-navigation';
import {
  canonicalSearch,
  filterProperties,
  propertyUrl,
} from '../features/properties/property-search';

function open(path = '/properties') {
  const memoryRouter = createMemoryRouter(router.routes, { initialEntries: [path] });
  render(<RouterProvider router={memoryRouter} />);
  return memoryRouter;
}

beforeEach(() => localStorage.clear());

describe('Property search contract', () => {
  it('combines city, query, category, budget, bedrooms, ownership and verification', () => {
    const params = new URLSearchParams(
      'city=Hubballi–Dharwad&q=Vidyanagar&category=Apartment&budget=50l-1cr&bhk=2&owner=1&verified=1',
    );
    expect(filterProperties(PROPERTY_LISTINGS, params).map((item) => item.id)).toEqual([
      'prop-102',
    ]);
    params.set('bhk', '3');
    expect(filterProperties(PROPERTY_LISTINGS, params)).toEqual([]);
    expect(filterProperties(PROPERTY_LISTINGS, new URLSearchParams('city=Mumbai'))).toEqual([]);
  });

  it('keeps rent and commercial flows and integer-paise budget boundaries', () => {
    expect(
      filterProperties(PROPERTY_LISTINGS, new URLSearchParams('intent=rent&budget=above-25k')).map(
        (item) => item.id,
      ),
    ).toEqual(['prop-103']);
    expect(
      filterProperties(PROPERTY_LISTINGS, new URLSearchParams('intent=commercial')).map(
        (item) => item.id,
      ),
    ).toEqual(['prop-103']);
    expect(
      filterProperties(PROPERTY_LISTINGS, new URLSearchParams('intent=plots&budget=under-50l')).map(
        (item) => item.id,
      ),
    ).toEqual(['prop-104']);
    const boundary = { ...PROPERTY_LISTINGS[1], pricePaise: 500000000 };
    expect(filterProperties([boundary], new URLSearchParams('budget=under-50l'))).toEqual([]);
    expect(filterProperties([boundary], new URLSearchParams('budget=50l-1cr'))).toHaveLength(1);
  });

  it('preserves legacy links while canonicalising a subsequent search', () => {
    const params = canonicalSearch(
      new URLSearchParams('type=rent&filter=commercial&popular=owner&search=Office'),
    );
    expect(params.get('intent')).toBe('rent');
    expect(params.get('category')).toBe('Commercial');
    expect(params.get('q')).toBe('Office');
    expect(params.get('owner')).toBe('1');
    expect(params.has('search')).toBe(false);
    expect(
      filterProperties(PROPERTY_LISTINGS, new URLSearchParams('intent=buy&type=flat')),
    ).toHaveLength(1);
    expect(
      new URL(
        propertyUrl('Delhi NCR', { q: 'Sector 3 & 4' }),
        'https://example.test',
      ).searchParams.get('q'),
    ).toBe('Sector 3 & 4');
  });

  it('never infers possession, furnishing or projects from missing fields', () => {
    for (const query of [
      'possession=ready',
      'furnished=1',
      'intent=projects',
      'intent=new-launch',
    ]) {
      expect(filterProperties(PROPERTY_LISTINGS, new URLSearchParams(query))).toEqual([]);
    }
  });

  it('keeps navigation intent and selected city when switching sections', () => {
    expect(navigationContent('For Tenants', 'Insights', 'Chennai').links).toContainEqual({
      label: 'Rent Apartments',
      href: '/properties?city=Chennai&intent=rent&category=Apartment',
    });
    expect(navigationContent('For Buyers', 'Commercial', 'Chennai').links).toContainEqual({
      label: 'Buy Commercial Property',
      href: '/properties?city=Chennai&intent=buy&category=Commercial',
    });
    expect(navigationContent('Insights', 'Buy a Home', 'Chennai').links).toContainEqual({
      label: 'Locality guides',
      href: '/properties?city=Chennai#localities',
    });
  });
});

describe('Dedicated property experience', () => {
  it('keeps the real logo and cycles through property scenes', () => {
    open();
    const hero = screen.getByRole('region', { name: 'Property discovery' });
    expect(within(hero).getByRole('img', { name: 'Buy N Build' })).toHaveAttribute(
      'src',
      '/logo-mark.png',
    );
    expect(within(hero).getByRole('link', { name: 'Explore apartments' })).toHaveAttribute(
      'href',
      '/properties?city=Hyderabad&category=Apartment&intent=buy#recommendations',
    );
    fireEvent.click(within(hero).getByRole('button', { name: 'Next property category' }));
    expect(within(hero).getByText('Independent homes')).toBeInTheDocument();
    fireEvent.click(within(hero).getByRole('button', { name: 'Previous property category' }));
    fireEvent.click(within(hero).getByRole('button', { name: 'Previous property category' }));
    expect(within(hero).getByRole('link', { name: 'Explore commercial spaces' })).toHaveAttribute(
      'href',
      '/properties?city=Hyderabad&category=Commercial&intent=commercial#recommendations',
    );
  });

  it('preserves entered city and keyword when changing search category without jumping to results', () => {
    const memoryRouter = open();
    fireEvent.change(screen.getByRole('combobox', { name: 'Location' }), {
      target: { value: 'Mumbai' },
    });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Locality, project or landmark' }), {
      target: { value: 'Office' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Rent' }));
    expect(memoryRouter.state.location.hash).toBe('');
    const params = new URLSearchParams(memoryRouter.state.location.search);
    expect(params.get('city')).toBe('Mumbai');
    expect(params.get('q')).toBe('Office');
    expect(params.get('intent')).toBe('rent');
    expect(screen.getByRole('searchbox', { name: 'Locality, project or landmark' })).toHaveValue(
      'Office',
    );
  });

  it('expands optional search fields without discarding their values when collapsed', () => {
    open();
    expect(screen.queryByRole('combobox', { name: 'Property type' })).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'More filters' });
    fireEvent.click(toggle);
    fireEvent.change(screen.getByRole('combobox', { name: 'Property type' }), {
      target: { value: 'Villa' },
    });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(screen.getByRole('combobox', { name: 'Property type' })).toHaveValue('Villa');
  });

  it('has one header and preserves the homepage navigation on its own layout', () => {
    open();
    expect(screen.getAllByRole('banner')).toHaveLength(1);
    expect(document.querySelector('nav[aria-label="Property navigation"]')).toBeInTheDocument();
    expect(document.querySelector('dialog.property-mobile-drawer')).toHaveAttribute(
      'aria-label',
      'Property navigation menu',
    );
    expect(screen.queryByRole('link', { name: 'Materials' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Services' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Buy N Build' })[0]).toHaveAttribute('href', '/');
  });

  it('opens the mega menu, changes category, uses selected-city links and restores focus on Escape', () => {
    open('/properties?city=Mumbai');
    // jsdom keeps the desktop navigation hidden because it does not apply media queries.
    const trigger = screen.getByRole('button', { name: 'For Buyers', hidden: true });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const menu = within(screen.getByLabelText('For Buyers navigation'));
    expect(
      menu.getByRole('link', { name: 'Verified properties in Mumbai', hidden: true }),
    ).toHaveAttribute('href', '/properties?city=Mumbai&verified=1');
    fireEvent.click(menu.getByRole('button', { name: 'Land / Plot', hidden: true }));
    expect(menu.getByRole('link', { name: 'Residential Plots', hidden: true })).toHaveAttribute(
      'href',
      '/properties?city=Mumbai&intent=plots',
    );
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });

  it('hydrates form controls from a URL, submits filters, and updates results', () => {
    const memoryRouter = open(
      '/properties?city=Hubballi–Dharwad&intent=buy&category=Apartment&q=Vidyanagar',
    );
    expect(screen.getByRole('combobox', { name: 'Property type' })).toHaveValue('Apartment');
    expect(screen.getByRole('searchbox', { name: 'Locality, project or landmark' })).toHaveValue(
      'Vidyanagar',
    );
    expect(screen.getAllByRole('article')).toHaveLength(1);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Locality, project or landmark' }), {
      target: { value: 'No such locality' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(memoryRouter.state.location.search).toContain('q=No+such+locality');
    expect(screen.getByText('No properties match this search yet.')).toBeInTheDocument();
  });

  it('saves only listing IDs on this device and exposes the real saved count', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Save 3 BHK Independent Luxury Villa' }));
    expect(JSON.parse(localStorage.getItem('buybuild_property_shortlist_guest') || '[]')).toEqual([
      'prop-101',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Saved on this device (1)' }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Your saved properties' })).toBeInTheDocument();
  });

  it('opens deep-linked details, traps focus, and cannot reveal locked contact data', () => {
    open('/properties?listing=prop-101');
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(PROPERTY_LISTINGS[0].contactState).toEqual({ status: 'locked' });
    const reveal = within(dialog).getByRole('button', { name: 'Reveal Contact Number' });
    fireEvent.click(reveal);
    expect(within(dialog).getByRole('status')).toHaveTextContent(
      'requires an authenticated server response',
    );
    expect(dialog).not.toHaveTextContent('+91');
    const signIn = within(dialog).getByRole('link', { name: 'Go to sign in' });
    signIn.focus();
    fireEvent.keyDown(signIn, { key: 'Tab' });
    expect(within(dialog).getByRole('button', { name: 'Close dialog' })).toHaveFocus();
  });
});
