import { describe, expect, it } from 'vitest';
import {
  affordability,
  loanForEmiPaise,
  monthlyEmiPaise,
  ratePerSqftRupees,
} from '../property-tools';
import { pageWindow } from '../components/SearchPagination';
import { withFirst } from '../../../shared/lib/browser-lists';

const LAKH = 100_000_00;

describe('property tools', () => {
  it('matches the textbook EMI: ₹50 L at 8.5% over 20 years is ₹43,391', () => {
    expect(monthlyEmiPaise(50 * LAKH, 8.5, 20)).toBe(43_391_00);
  });

  it('repays in equal parts at a zero rate, and nothing for nothing', () => {
    expect(monthlyEmiPaise(12 * LAKH, 0, 10)).toBe(10_000_00);
    expect(monthlyEmiPaise(0, 8.5, 20)).toBe(0);
    expect(monthlyEmiPaise(10 * LAKH, 8.5, 0)).toBe(0);
  });

  it('runs the EMI backwards to within a rupee per lakh', () => {
    const loan = loanForEmiPaise(monthlyEmiPaise(50 * LAKH, 8.5, 20), 8.5, 20);
    expect(Math.abs(loan - 50 * LAKH)).toBeLessThan(50 * 100);
  });

  it('leaves half of take-home pay for EMIs, minus the ones already paid', () => {
    const result = affordability(1 * LAKH, 10_000_00, 8.5, 20);
    expect(result.emiPaise).toBe(40_000_00);
    // A loan is at most 75% of a price above ₹75 L, so the price is never below the loan.
    expect(result.pricePaise).toBeGreaterThan(result.loanPaise);
  });

  it('cannot afford anything when existing EMIs eat the allowance', () => {
    expect(affordability(50_000_00, 40_000_00, 8.5, 20)).toEqual({
      emiPaise: 0,
      loanPaise: 0,
      pricePaise: 0,
    });
  });

  it('gives a rate per square foot only for a real area', () => {
    expect(ratePerSqftRupees(1 * 100 * LAKH, 1250)).toBe(8000);
    expect(ratePerSqftRupees(50 * LAKH, 0)).toBeNull();
  });
});

describe('pagination window', () => {
  it('shows first, last and two either side, with gaps', () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(5, 10)).toEqual([1, 'gap', 3, 4, 5, 6, 7, 'gap', 10]);
    expect(pageWindow(2, 4)).toEqual([1, 2, 3, 4]);
  });
});

describe('browser lists', () => {
  it('puts the newest first, once, within the cap', () => {
    expect(withFirst(['a', 'b', 'c'], 'b', 3)).toEqual(['b', 'a', 'c']);
    expect(withFirst(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b']);
  });
});
