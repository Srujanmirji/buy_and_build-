import { describe, expect, it } from 'vitest';
import { directorySearchTerms, expertFilters, providerFilters } from '../directory-catalogue';
import { canonicalServiceType, serviceTypeAliases } from '@buybuild/contracts/service-taxonomy';

describe('service type filter', () => {
  it('normalizes legacy IDs and leaves unknown query values unchanged', () => {
    expect(canonicalServiceType('plumbing_contractors')).toBe('plumbers');
    expect(serviceTypeAliases('plumbing_contractors')).toContain('plumbers');
    expect(serviceTypeAliases('plumbers')).toContain('plumbing_contractors');
    expect(canonicalServiceType('constructor')).toBe('constructor');
    expect(canonicalServiceType('__proto__')).toBe('__proto__');
  });
  it('gives repeated worksheet labels independent checkboxes', () => {
    const home = providerFilters[0]?.niches[1];
    const welders = home?.options.filter(({ label }) => label === 'WELDER') ?? [];
    expect(welders).toHaveLength(2);
    expect(welders[0]?.id).not.toBe(welders[1]?.id);
    expect(welders[0]?.terms).toEqual(welders[1]?.terms);
  });

  it('keeps the Sheet1 sections and selectable rows without sub-services', () => {
    expect(providerFilters.map(({ heading }) => heading)).toEqual([
      'BUILD AND REPAIR',
      'HOME HYGIENE',
      'APPLIANCE AND ELECTRONICS REPAIR',
      'EVENTS',
      'TRAVEL',
      null,
    ]);
    expect(
      providerFilters.at(-1)?.niches.flatMap(({ options }) => options.map(({ label }) => label)),
    ).toEqual(['AUTOMOBILE/VEHICLE SERVICES', 'BOOK TICKETS']);
    expect(expertFilters[0]?.niches[0]?.options).toHaveLength(18);
  });
  it('expands ALL OPTION within its niche and preserves existing category links', () => {
    const params = new URLSearchParams({
      category: 'electricians',
      serviceFilter: 'construction_equipments:1',
    });
    const terms = directorySearchTerms(params, false);
    expect(terms).toContain('excavator_services');
    expect(terms).toContain('electricians');
    expect(terms).not.toContain('plumbers');
  });
  it('fits the full client catalogue into the directory search limits', () => {
    const ids = providerFilters.flatMap(({ niches }) =>
      niches.flatMap(({ options }) => options.map(({ id }) => id)),
    );
    const terms = directorySearchTerms(
      new URLSearchParams({ serviceFilter: ids.join(',') }),
      false,
    );
    expect(terms.length).toBeLessThanOrEqual(150);
    expect(terms.join(',').length).toBeLessThanOrEqual(4000);
  });
});
