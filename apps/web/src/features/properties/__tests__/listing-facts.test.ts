import { describe, expect, it } from 'vitest';
import type { PublicListing } from '@buybuild/contracts/types';
import { floorLabel, humanise, listingFacts } from '../listing-facts';

const BASE: PublicListing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-000001',
  title: '2 BHK in Unkal',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Unkal',
  city: 'Hubballi',
  state: 'Karnataka',
  isVerified: false,
  isAvailable: true,
  publishedAt: '2026-10-01T00:00:00.000Z',
};

describe('floorLabel', () => {
  it('reads like a person would say it', () => {
    expect(floorLabel(0, 4)).toBe('Ground of 4');
    expect(floorLabel(2, 4)).toBe('2nd of 4');
    expect(floorLabel(11, 14)).toBe('11th of 14');
    expect(floorLabel(23, null)).toBe('23rd');
  });

  it('says nothing when the poster gave no floor', () => {
    expect(floorLabel(null, 4)).toBeNull();
  });
});

describe('humanise', () => {
  it('turns a stored value into words', () => {
    expect(humanise('north_east')).toBe('North east');
    expect(humanise('commercial_office')).toBe('Commercial office');
  });
});

describe('listingFacts', () => {
  it('lists only what the poster told us', () => {
    expect(listingFacts(BASE)).toEqual([]);
  });

  it('describes a flat in the order a buyer checks it', () => {
    const facts = listingFacts({
      ...BASE,
      builtUpAreaSqft: 1260,
      carpetAreaSqft: 980,
      propertyFloor: 2,
      totalFloors: 4,
      facing: 'south_east',
      propertyAgeYears: 3,
      balconies: 3,
      furnishing: 'fully_furnished',
      parking: 'four_wheeler',
      possessionStatus: 'ready',
    });

    expect(facts.map((fact) => fact.label)).toEqual([
      'Carpet area',
      'Floor',
      'Facing',
      'Age',
      'Balconies',
      'Furnishing',
      'Parking',
      'Possession',
    ]);
    expect(facts).toContainEqual({ label: 'Floor', value: '2nd of 4' });
    expect(facts).toContainEqual({ label: 'Facing', value: 'South east' });
    expect(facts).toContainEqual({ label: 'Furnishing', value: 'Fully furnished' });
    expect(facts).toContainEqual({ label: 'Parking', value: 'Car' });
    expect(facts).toContainEqual({ label: 'Possession', value: 'Ready to move' });
  });

  it('calls a brand-new building new rather than zero years old', () => {
    expect(listingFacts({ ...BASE, propertyAgeYears: 0 })).toContainEqual({
      label: 'Age',
      value: 'Under a year',
    });
  });

  it('gives a house its plot as well as its built-up area', () => {
    const facts = listingFacts({ ...BASE, propertyType: 'villa', builtUpAreaSqft: 1800, plotAreaSqft: 2400 });

    expect(facts).toContainEqual({ label: 'Plot area', value: expect.stringContaining('2,400') });
  });

  it('does not repeat a plot area the headline already shows', () => {
    const facts = listingFacts({ ...BASE, propertyType: 'plot', plotAreaSqft: 2400 });

    expect(facts.map((fact) => fact.label)).not.toContain('Plot area');
  });

  it('says plainly when there is no parking', () => {
    expect(listingFacts({ ...BASE, parking: 'none' })).toContainEqual({
      label: 'Parking',
      value: 'None',
    });
  });
});
