import { describe, expect, it } from 'vitest';
import { groupedServiceOptions } from '../service-types';

describe('service type filter', () => {
  it('gives each filter value one checkbox, so two never tick together', () => {
    const values = groupedServiceOptions.flatMap((group) => group.options.map((o) => o.value));
    expect(new Set(values).size).toBe(values.length);
  });

  it('puts construction first and keeps every group', () => {
    expect(groupedServiceOptions.map((group) => group.heading).slice(0, 2)).toEqual([
      'Civil Contractors',
      'Contractors',
    ]);
    expect(groupedServiceOptions).toHaveLength(14);
    expect(groupedServiceOptions.every((group) => group.options.length > 0)).toBe(true);
  });
});
