import { describe, expect, it } from 'vitest';
import { canonicalServiceType } from '@buybuild/contracts/service-taxonomy';
import { expertFilters, providerFilters } from '@buybuild/contracts/trade-catalogue';
import {
  buildCatalogueExamples,
  exampleExperts,
  exampleProviders,
  findExampleProvider,
  showDirectoryExamples,
} from '../directory-examples';

const options = (filters: typeof providerFilters) =>
  filters.flatMap(({ niches }) => niches.flatMap(({ options }) => options)).filter((o) => !o.all);

describe('directory examples', () => {
  it('has an example provider for every option in the client catalogue', () => {
    const categories = new Set(exampleProviders.map(({ provider }) => provider.category));
    const missing = options(providerFilters)
      .map((option) => `${option.label} → ${canonicalServiceType(option.terms[0]!)}`)
      .filter((entry) => !categories.has(entry.split(' → ')[1]!));
    expect(missing).toEqual([]);
  });

  it('has an example expert for every option in the expert catalogue', () => {
    const missing = options(expertFilters)
      .filter(
        (option) =>
          !exampleExperts.some(({ profile }) =>
            [...profile.expertTypes, ...profile.specializations].some((type) =>
              option.terms.some((term) => term.toLowerCase() === type.toLowerCase()),
            ),
          ),
      )
      .map((option) => option.label);
    expect(missing).toEqual([]);
  });

  it('gives every example its own listing code', () => {
    const codes = [...exampleProviders, ...exampleExperts].map(({ provider }) => provider.listingCode);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.every((code) => code.startsWith('EXAMPLE-'))).toBe(true);
  });

  it('keeps a locked example’s number out of its props', () => {
    for (const { contact } of buildCatalogueExamples().providers) {
      if (contact.state === 'locked') expect(contact).toEqual({ state: 'locked' });
    }
  });

  it('prices every example in whole paise', () => {
    const { work } = buildCatalogueExamples();
    for (const { services } of Object.values(work)) {
      for (const { pricePaise } of services) expect(Number.isInteger(pricePaise)).toBe(true);
    }
  });

  it('stays off in the test run, so real-data assertions never see examples', () => {
    expect(showDirectoryExamples).toBe(false);
    expect(findExampleProvider('EXAMPLE-1')).toBeUndefined();
  });
});
