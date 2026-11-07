import { describe, expect, it } from 'vitest';
import { groupedServiceOptions } from '../service-types';
import { canonicalServiceType, serviceTypeAliases } from '@buybuild/contracts/service-taxonomy';

describe('service type filter', () => {
  it('normalizes legacy IDs and leaves unknown query values unchanged', () => {
    expect(canonicalServiceType('plumbing_contractors')).toBe('plumbers');
    expect(serviceTypeAliases('plumbing_contractors')).toContain('plumbers');
    expect(serviceTypeAliases('plumbers')).toContain('plumbing_contractors');
    expect(canonicalServiceType('constructor')).toBe('constructor');
    expect(canonicalServiceType('__proto__')).toBe('__proto__');
  });
  it('gives each filter value one checkbox, so two never tick together', () => {
    const values = groupedServiceOptions.flatMap((group) => group.options.map((o) => o.value));
    expect(new Set(values).size).toBe(values.length);
  });

  it('puts construction first and keeps every group', () => {
    expect(groupedServiceOptions.map((group) => group.heading).slice(0, 2)).toEqual([
      'Civil Contractors',
      'Contractors',
    ]);
    expect(groupedServiceOptions).toHaveLength(16);
    expect(groupedServiceOptions.every((group) => group.options.length > 0)).toBe(true);
  });
  it('exposes existing cleaning definitions and new earthing, demolition and machinery trades', () => {
    const values = groupedServiceOptions.flatMap((group) => group.options.map((o) => o.value));
    expect(values).toEqual(
      expect.arrayContaining([
        'clean_full_home',
        'clean_bathroom',
        'clean_tank',
        'clean_sofa',
        'demolition',
        'earthing_installation',
        'earthing_testing',
        'chemical_earthing',
        'lightning_protection',
        'excavator_services',
        'earthmoving',
        'crane_services',
        'concrete_equipment_hire',
        'compactor_hire',
        'machinery_maintenance',
      ]),
    );
    expect(values).not.toContain('painting_contractors');
    expect(values.filter((value) => value === 'painting')).toHaveLength(1);
  });
});
