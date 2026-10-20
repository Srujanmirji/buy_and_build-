import { describe, expect, it } from 'vitest';
import { availabilityLabel, estimateEmi, loanToValue, todayInIndia } from '../lib/emi';

/**
 * The EMI estimate and the availability label. Reference figures were worked
 * out separately from the standard amortisation formula, not by this code.
 */
const RUPEE = 100;
const LAKH = 100_000 * RUPEE;

describe('the EMI estimate', () => {
  it('lends what the RBI allows at each price band', () => {
    expect(loanToValue(25 * LAKH)).toBe(0.9);
    expect(loanToValue(30 * LAKH)).toBe(0.9);
    expect(loanToValue(54 * LAKH)).toBe(0.8);
    expect(loanToValue(75 * LAKH)).toBe(0.8);
    expect(loanToValue(78 * LAKH)).toBe(0.75);
  });

  it.each([
    [25 * LAKH, 22_50_000, 19_526],
    [54 * LAKH, 43_20_000, 37_490],
    [78 * LAKH, 58_50_000, 50_768],
    [160 * LAKH, 1_20_00_000, 1_04_139],
  ])('prices %i paise at the reference EMI', (price, loanRupees, emiRupees) => {
    const estimate = estimateEmi(price, 'apartment');

    expect(estimate?.loanPaise).toBe(loanRupees * RUPEE);
    expect(estimate?.emiPaise).toBe(emiRupees * RUPEE);
  });

  it('gives no estimate for property a home loan does not finance', () => {
    for (const type of ['plot', 'commercial_office', 'commercial_shop', 'warehouse', 'agricultural']) {
      expect(estimateEmi(78 * LAKH, type)).toBeNull();
    }
    expect(estimateEmi(78 * LAKH, 'villa')).not.toBeNull();
  });

  it('gives no estimate without a price', () => {
    expect(estimateEmi(null, 'apartment')).toBeNull();
    expect(estimateEmi(0, 'apartment')).toBeNull();
  });
});

describe('availability', () => {
  // 18:00 UTC is 23:30 in India, still the 19th there.
  const lateEvening = new Date('2026-10-19T18:00:00Z');

  it('reads the date in India, not in the server’s time zone', () => {
    expect(todayInIndia(lateEvening)).toBe('2026-10-19');
    // 19:00 UTC is 00:30 IST on the 20th.
    expect(todayInIndia(new Date('2026-10-19T19:00:00Z'))).toBe('2026-10-20');
  });

  it('says "Now" for a date that has come, and the date for one that has not', () => {
    expect(availabilityLabel('2026-10-01', lateEvening)).toBe('Now');
    expect(availabilityLabel('2026-10-19', lateEvening)).toBe('Now');
    expect(availabilityLabel('2026-11-05', lateEvening)).toBe('From 5 Nov');
  });

  it('claims nothing the poster did not say', () => {
    expect(availabilityLabel(null, lateEvening)).toBeNull();
  });
});
