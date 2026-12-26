import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_DRAFT } from '@buybuild/utils/listing-form/post-property';
import { sidePatch, sidesLine } from './plotSides.ts';

const PLOT = { ...EMPTY_DRAFT, category: 'plot', propertyType: 'plot', plotBreadth: '40', areaUnit: 'sqft' } as const;

test('the second side works the area out, and a changed side keeps it right', () => {
  assert.deepEqual(sidePatch(PLOT, 'plotLength', '60'), { plotLength: '60', area: '2400' });
  assert.deepEqual(sidePatch({ ...PLOT, plotLength: '60', area: '2,400' }, 'plotLength', '50'), { plotLength: '50', area: '2000' });
  assert.deepEqual(sidePatch({ ...PLOT, areaUnit: 'sqyd' }, 'plotLength', '60'), { plotLength: '60', area: '266.67' });
});

test('an area the poster typed, or one in another unit, is left alone', () => {
  assert.deepEqual(sidePatch({ ...PLOT, area: '2350' }, 'plotLength', '60'), { plotLength: '60' });
  assert.deepEqual(sidePatch({ ...PLOT, areaUnit: 'acre' }, 'plotLength', '60'), { plotLength: '60' });
  assert.deepEqual(sidePatch(PLOT, 'plotLength', ''), { plotLength: '' });
});

test('says the sides in feet and the area in the other unit', () => {
  assert.equal(sidesLine({ ...PLOT, plotLength: '60' }), '40 by 60 feet, about 267 sq yd');
  assert.equal(sidesLine(PLOT), '');
});
