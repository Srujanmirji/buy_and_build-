import { describe, expect, it } from 'vitest';
import { formatArea, formatINR, formatPropertyPrice } from '../lib/formatters';

describe('formatINR', () => {
  it('formats integer paise as whole rupees', () => {
    expect(formatINR(38000)).toBe('₹380');
  });

  it('keeps paise when the amount is not a whole rupee', () => {
    expect(formatINR(38050)).toBe('₹380.50');
  });
});

describe('formatArea', () => {
  it('groups the number the Indian way', () => {
    expect(formatArea(145000)).toBe('1,45,000 sq.ft');
  });
});

describe('formatPropertyPrice', () => {
  it('writes crores the way Indian listings do', () => {
    expect(formatPropertyPrice(7_500_000_000)).toBe('₹7.5 Cr'); // ₹7,50,00,000
    expect(formatPropertyPrice(10_000_000_000)).toBe('₹10 Cr');
  });

  it('writes lakhs below a crore', () => {
    expect(formatPropertyPrice(85_000_000)).toBe('₹8.5 L'); // ₹8,50,000
  });

  it('drops a trailing zero rather than implying precision', () => {
    expect(formatPropertyPrice(30_000_000_000)).toBe('₹30 Cr');
  });

  it('falls back to full rupees below a lakh', () => {
    expect(formatPropertyPrice(4_500_000)).toBe('₹45,000');
  });
});
