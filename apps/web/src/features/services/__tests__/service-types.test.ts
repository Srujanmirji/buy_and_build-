import { describe, expect, it } from 'vitest';
import { expertFilters, providerFilters } from '@buybuild/contracts/trade-catalogue';
import { directorySearchTerms } from '../directory-catalogue';
import { canonicalServiceType, serviceTypeAliases } from '@buybuild/contracts/service-taxonomy';

describe('service type filter', () => {
  it('normalizes legacy IDs and leaves unknown query values unchanged', () => {
    expect(canonicalServiceType('plumbing_contractors')).toBe('plumbers');
    expect(serviceTypeAliases('plumbing_contractors')).toContain('plumbers');
    expect(serviceTypeAliases('plumbers')).toContain('plumbing_contractors');
    expect(canonicalServiceType('constructor')).toBe('constructor');
    expect(canonicalServiceType('__proto__')).toBe('__proto__');
  });
  it('shows a repeated worksheet label once without renumbering later links', () => {
    const options = providerFilters[0]?.niches[1]?.options ?? [];
    expect(options.filter(({ label }) => label === 'WELDER')).toHaveLength(1);
    expect(options.find(({ label }) => label === 'SOLAR TECHNITIAN')?.id).toBe('home_repairs:16');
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
  it('lists the 31 construction contractors from the updated Sheet1, keeping saved categories', () => {
    const niche = providerFilters[0]?.niches.find(({ heading }) => heading === 'CONSTRUCTION CONTRACTORS');
    const options = niche?.options ?? [];
    expect(options.map(({ label }) => label)).toEqual([
      'ALL OPTION',
      'ELECTRICAL CONTRACTORS',
      'PLUMBING CONTRACTORS',
      'CARPENTRY CONTRACTORS',
      'FLOORING & TILING CONTRACTORS',
      'FURNITURE CONTRACTORS',
      'INTERIOR DECORATION CONTRACTORS',
      'PAINTING CONTRACTORS',
      'GROUTING & WATERPROOFING CONTRACTORS',
      'LABOUR CONTRACTORS',
      'ALUMINIUM PARTITION & WINDOW CONTRACTORS',
      'ROOFING & ROOF SHEETING CONTRACTORS',
      'POP & FALSE CEILING CONTRACTORS',
      'DEMOLITION CONTRACTORS',
      'BOREWELL & DRILLING CONTRACTORS',
      'MODULAR KITCHEN CONTRACTORS',
      'CARPET, CURTAIN & MATTING CONTRACTORS',
      'SOLAR ENERGY CONTRACTORS',
      'ANTI-TERMITE CONTRACTORS',
      'PASSAGE PAVING CONTRACTORS',
      'COMPOUND WALL & FENCING CONTRACTORS',
      'BUILDING & CONSTRUCTION CONTRACTORS',
      'CIVIL CONTRACTORS',
      'DRAINAGE CONTRACTORS',
      'ELEVATOR CONTRACTORS',
      'FABRICATION & WELDING CONTRACTORS',
      'FIRE FIGHTING CONTRACTORS',
      'GARDEN CONTRACTORS',
      'PIPELINE CONTRACTORS',
      'ROAD CONSTRUCTION CONTRACTORS',
      'SWIMMING POOL CONSTRUCTION CONTRACTORS',
      'WALLPAPER CONTRACTORS',
    ]);
    // Renamed rows keep the id and category they were saved and shared under.
    const byLabel = (label: string) => options.find((option) => option.label === label);
    expect(byLabel('PASSAGE PAVING CONTRACTORS')).toMatchObject({
      id: 'construction_contractors:20',
      terms: ['passage_pavour_contractors'],
    });
    expect(byLabel('COMPOUND WALL & FENCING CONTRACTORS')?.terms).toEqual([
      'wall_compound_and_fencing_contractor',
    ]);
    expect(byLabel('BOREWELL & DRILLING CONTRACTORS')?.terms).toEqual(['borewell_contractors']);
    expect(byLabel('CARPET, CURTAIN & MATTING CONTRACTORS')?.terms).toEqual([
      'curtain_and_matting_contractors',
    ]);
    expect(byLabel('BUILDING & CONSTRUCTION CONTRACTORS')).toMatchObject({
      id: 'construction_contractors:22',
      terms: ['contractors'],
    });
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
