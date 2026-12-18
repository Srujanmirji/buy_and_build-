import { describe, expect, test } from 'vitest';
import { priceWithGstPaise } from '../price-with-gst';

describe('priceWithGstPaise', () => {
  test('adds GST in whole paise', () => {
    expect(priceWithGstPaise(36500, 2800)).toBe(46720);
    expect(priceWithGstPaise(10001, 500)).toBe(10501);
  });
  test('a zero rate changes nothing', () => {
    expect(priceWithGstPaise(36500, 0)).toBe(36500);
  });
});
