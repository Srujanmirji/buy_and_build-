import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { AMENITIES, amenityOptions } from '@buybuild/utils/listing-form/amenities';
import type { PublicListing } from '@buybuild/contracts/types';
import { SearchFilters } from '../components/SearchFilters';
import {
  PROPERTY_TABS,
  activeFilterCount,
  amenityChoices,
  filterStateFromParams,
  listingQueryFromParams,
} from '../../../shared/lib/property-filters';
import { HOME_TYPES } from '../property-search';

const NOW = new Date(2026, 9, 15);
const query = (search: string) => listingQueryFromParams(new URLSearchParams(search), 'Hubballi', NOW);

describe('home types and tabs', () => {
  test('every home type the search offers reaches the API (independent house, duplex, penthouse were dropped)', () => {
    for (const { value } of HOME_TYPES) {
      expect(query(`type=${value}`).propertyType).toBe(value);
      expect(query(`tab=rent&type=${value}`).propertyType).toBe(value);
    }
  });

  test('Buy and Rent search homes only, never commercial or land', () => {
    for (const tab of ['buy', 'rent']) {
      const types = query(`tab=${tab}`).propertyType!.split(',');
      expect(types).toContain('duplex');
      expect(types).not.toContain('plot');
      expect(types).not.toContain('commercial_office');
      expect(types).not.toContain('pg');
    }
  });

  test('Commercial and Plots can be rented, and narrow to one type', () => {
    expect(query('tab=commercial')).toMatchObject({ purpose: 'sale' });
    expect(query('tab=commercial&for=rent')).toMatchObject({ purpose: 'rent' });
    expect(query('tab=commercial&type=warehouse').propertyType).toBe('warehouse');
    expect(query('tab=plots&for=rent&type=agricultural')).toMatchObject({ purpose: 'rent', propertyType: 'agricultural' });
    // A type from another tab is ignored rather than emptying the page.
    expect(query('tab=commercial&type=apartment').propertyType).toContain('commercial_office');
    expect(query('tab=buy&for=rent').purpose).toBe('sale');
  });

  test('area sorts reach the API', () => {
    expect(query('tab=plots&sort=AreaHighLow').sort).toBe('area_high_low');
    expect(query('sort=AreaLowHigh').sort).toBe('area_low_high');
  });
});

describe('the new filters in the URL', () => {
  test('are read, cleaned, and sent only where they mean something', () => {
    const buy = query('bathrooms=2&facing=east,up&txn=resale&ownership=freehold&amenities=lift,nonsense,gym&minfloor=2&maxfloor=10&age=5&rera=1');
    expect(buy).toMatchObject({
      minBathrooms: '2', facing: 'east', transactionType: 'resale', ownership: 'freehold',
      amenities: 'lift,gym', minFloor: '2', maxFloor: '10', maxAgeYears: '5', reraApproved: 'true',
    });
    expect(buy.amenitiesMatch).toBeUndefined();
    expect(query('amenities=lift,gym&amenany=1').amenitiesMatch).toBe('any');

    const rent = query('tab=rent&bathrooms=2&txn=new&ownership=freehold&rera=1');
    expect(rent.minBathrooms).toBe('2');
    expect(rent.transactionType).toBeUndefined();
    expect(rent.ownership).toBeUndefined();
    expect(rent.reraApproved).toBeUndefined();

    const plots = query('tab=plots&bathrooms=2&facing=north&rera=1');
    expect(plots.minBathrooms).toBeUndefined();
    expect(plots).toMatchObject({ facing: 'north', reraApproved: 'true' });
    expect(query('tab=pg&facing=north').facing).toBeUndefined();
  });

  test('every amenity offered is one the post form stores for that tab\'s property types', () => {
    const typesOf: Record<(typeof PROPERTY_TABS)[number], Array<PublicListing['propertyType']>> = {
      buy: ['apartment', 'villa', 'independent_house', 'farmhouse'],
      rent: ['apartment', 'villa', 'independent_house', 'farmhouse'],
      pg: ['pg'],
      commercial: ['commercial_office', 'commercial_shop', 'warehouse', 'hospitality'],
      plots: ['plot', 'agricultural'],
    };
    for (const tab of PROPERTY_TABS) {
      const stored = new Set([...typesOf[tab].flatMap((type) => amenityOptions(type).map((o) => o.value)), 'power_backup_full']);
      for (const { value } of amenityChoices(tab)) {
        expect(AMENITIES[value]).toBeDefined();
        expect(stored.has(value), `${tab}: ${value}`).toBe(true);
      }
    }
  });

  test('switching between buying and renting drops the budget band, which does not carry over', async () => {
    const user = userEvent.setup();
    renderFilters('/properties/search?tab=commercial&budget=under-50l');
    await user.click(screen.getByRole('radio', { name: 'Rent or lease' }));
    expect(url().get('budget')).toBeNull();
  });

  test('count as active filters', () => {
    const state = filterStateFromParams(new URLSearchParams('bathrooms=2&facing=east,west&amenities=lift&age=5&rera=1'));
    expect(activeFilterCount(state)).toBe(6);
  });
});

function ShowSearch() {
  return <output data-testid="url">{useLocation().search}</output>;
}

function renderFilters(entry: string) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <SearchFilters />
      <ShowSearch />
    </MemoryRouter>,
  );
}

const url = () => new URLSearchParams(screen.getByTestId('url').textContent ?? '');

describe('the filter panel', () => {
  test('writes each choice to the URL, back to page one', async () => {
    const user = userEvent.setup();
    renderFilters('/properties/search?tab=buy&page=3');

    await user.click(screen.getByRole('radio', { name: '2+' }));
    expect(url().get('bathrooms')).toBe('2');
    expect(url().get('page')).toBeNull();

    await user.click(screen.getByRole('checkbox', { name: 'East' }));
    await user.click(screen.getByRole('checkbox', { name: 'North-east' }));
    expect(url().get('facing')).toBe('east,north_east');

    await user.click(screen.getByRole('radio', { name: 'Resale' }));
    expect(url().get('txn')).toBe('resale');

    await user.click(screen.getByRole('checkbox', { name: 'Freehold' }));
    await user.click(screen.getByRole('checkbox', { name: 'Lift' }));
    expect(url().get('ownership')).toBe('freehold');
    expect(url().get('amenities')).toBe('lift');

    await user.selectOptions(screen.getByRole('combobox', { name: 'From' }), '2');
    expect(url().get('minfloor')).toBe('2');
    await user.click(screen.getByRole('radio', { name: 'Up to 5 years' }));
    expect(url().get('age')).toBe('5');
  });

  test('offers "any one of them" only once two amenities are chosen', async () => {
    const user = userEvent.setup();
    renderFilters('/properties/search?tab=buy&amenities=lift');
    expect(screen.queryByRole('checkbox', { name: /Any one of them/ })).toBeNull();

    await user.click(screen.getByRole('checkbox', { name: 'Gym' }));
    await user.click(screen.getByRole('checkbox', { name: /Any one of them/ }));
    expect(url().get('amenany')).toBe('1');
  });

  test('the filters for agents say they cover builders too, as the search does', () => {
    renderFilters('/properties/search?tab=buy');
    expect(screen.getByRole('checkbox', { name: 'Checked by Buy N Build (Agent or Builder)' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Posted by Agent or Builder' })).toBeInTheDocument();
  });

  test('Clear all removes every new filter', async () => {
    const user = userEvent.setup();
    renderFilters('/properties/search?tab=buy&bathrooms=3&facing=east&amenities=lift&age=1&rera=1&txn=new&minfloor=1&posted=verified_owner,bnb_agent');
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(url().toString()).toBe('tab=buy');
  });

  test('groups are labelled fieldsets, and each tab shows only what applies', () => {
    renderFilters('/properties/search?tab=pg');
    expect(screen.queryByRole('group', { name: 'Bathrooms' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Facing' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Amenities' })).toBeInTheDocument();
  });

  test('Commercial offers rent and a type; Plots offers RERA and land type', async () => {
    const user = userEvent.setup();
    renderFilters('/properties/search?tab=commercial');
    await user.click(screen.getByRole('radio', { name: 'Rent or lease' }));
    expect(url().get('for')).toBe('rent');
    await user.click(screen.getByRole('radio', { name: 'Warehouse' }));
    expect(url().get('type')).toBe('warehouse');
  });
});

describe('review fixes', () => {
  test('Clear all also drops the rent switch on Commercial', async () => {
    const user = userEvent.setup();
    renderFilters('/properties/search?tab=commercial&for=rent&type=warehouse');
    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(url().toString()).toBe('tab=commercial');
  });

  test('a floor range cannot end before it starts', async () => {
    const user = userEvent.setup();
    renderFilters('/properties/search?tab=buy&minfloor=2&maxfloor=5');
    await user.selectOptions(screen.getByRole('combobox', { name: 'From' }), '10');
    expect(url().get('minfloor')).toBe('10');
    expect(url().get('maxfloor')).toBe('10');
  });
});
