import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import {
  EMPTY_REQUIREMENT_DRAFT,
  bandsFor,
  fromRequirement,
  hasDraftChanges,
  intentPatch,
  isWholeDraft,
  requirementErrors,
  toPatch,
  toRequest,
  type RequirementDraft,
} from './requirementForm.ts';

const draft = (overrides: Partial<RequirementDraft> = {}): RequirementDraft => ({
  ...EMPTY_REQUIREMENT_DRAFT,
  intent: 'buy',
  propertyTypes: ['apartment'],
  city: 'Pune',
  ...overrides,
});

const saved = (overrides: Partial<MyBuyerRequirement> = {}): MyBuyerRequirement => ({
  id: '0b7a1c2e-0000-4000-8000-000000000000',
  status: 'open',
  intent: 'buy',
  propertyTypes: ['apartment'],
  city: 'Pune',
  localities: [],
  bedrooms: [],
  furnishing: [],
  contactPreference: 'in_app',
  responseCount: 0,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  ...overrides,
});

test('a new requirement starts private, with nothing chosen', () => {
  assert.equal(EMPTY_REQUIREMENT_DRAFT.contactPreference, 'in_app');
  const errors = requirementErrors(EMPTY_REQUIREMENT_DRAFT);
  assert.deepEqual(Object.keys(errors).sort(), ['city', 'intent', 'propertyTypes']);
});

test('only a real change to the answers counts as one', () => {
  const first = draft({ propertyTypes: ['apartment', 'villa'] });
  assert.equal(hasDraftChanges(draft({ propertyTypes: ['apartment', 'villa'] }), first), false);
  // Taken off and put back: the same answer, in another order.
  assert.equal(hasDraftChanges({ ...first, propertyTypes: ['villa', 'apartment'] }, first), false);
  assert.equal(hasDraftChanges({ ...first, propertyTypes: ['apartment'] }, first), true);
  assert.equal(hasDraftChanges({ ...first, note: 'Near a school' }, first), true);
});

test('a kept draft is shown again only when the form still has every answer in it', () => {
  const kept = JSON.parse(JSON.stringify(draft({ note: 'Near a school' })));
  assert.equal(isWholeDraft(kept), true);
  assert.equal(isWholeDraft({ ...kept, note: undefined }), false);
  assert.equal(isWholeDraft({ ...kept, bedrooms: [2] }), false);
  assert.equal(isWholeDraft({ ...kept, propertyTypes: ['castle'] }), false);
});

test('a valid draft has no errors and leaves empty answers out of the request', () => {
  assert.deepEqual(requirementErrors(draft()), {});
  assert.deepEqual(toRequest(draft()), {
    intent: 'buy',
    propertyTypes: ['apartment'],
    city: 'Pune',
    contactPreference: 'in_app',
  });
});

test('a phone number in the city or localities is refused as the API refuses it', () => {
  assert.match(requirementErrors(draft({ city: 'Pune 98450 12345' })).city ?? '', /Remove phone numbers/);
  assert.match(requirementErrors(draft({ localities: 'Baner, call 98450 12345' })).localities ?? '', /Remove phone numbers/);
});

test('limits on localities, area and note are held', () => {
  const many = Array.from({ length: 11 }, (_, index) => `Place${index}`).join(',');
  assert.match(requirementErrors(draft({ localities: many })).localities ?? '', /up to 10/);
  assert.ok(requirementErrors(draft({ areaMin: '0' })).areaMin);
  assert.ok(requirementErrors(draft({ areaMin: '12x' })).areaMin);
  assert.ok(requirementErrors(draft({ areaMax: '10000001' })).areaMax);
  assert.match(requirementErrors(draft({ areaMin: '900', areaMax: '800' })).areaMax ?? '', /below the smallest/);
  assert.ok(requirementErrors(draft({ note: 'x'.repeat(1001) })).note);
});

test('the budget follows the sale or rent scale, and switching intent starts the choice again', () => {
  const sale = bandsFor(draft());
  const rent = bandsFor(draft({ intent: 'rent' }));
  assert.equal(sale[0]?.id, 'all');
  assert.ok(sale.some((band) => band.id === '50l-1cr'));
  assert.ok(rent.some((band) => band.id === '10k-25k'));
  assert.deepEqual(intentPatch('rent'), { intent: 'rent', budgetBand: 'all', savedBudget: null, isBudgetLocked: false, possession: '' });
});

test('a chosen band becomes integer paise, and possession is sent only when buying', () => {
  const buy = toRequest(draft({ budgetBand: '50l-1cr', possession: 'ready', bedrooms: ['2', '3'], areaMin: '1,000' }));
  assert.equal(buy.budgetMinPaise, 5_000_000_00);
  assert.equal(buy.budgetMaxPaise, 10_000_000_00);
  assert.equal(buy.possession, 'ready');
  assert.deepEqual(buy.bedrooms, [2, 3]);
  assert.equal(buy.areaMinSqft, 1000);
  assert.equal(toRequest(draft({ intent: 'rent', possession: 'ready' })).possession, undefined);
});

test('editing: what was saved loads back, and only changes are sent', () => {
  const original = saved({ budgetMinPaise: 5_000_000_00, budgetMaxPaise: 10_000_000_00, localities: ['Baner'], note: 'Near a school' });
  const form = fromRequirement(original);
  assert.equal(form.budgetBand, '50l-1cr');
  assert.deepEqual(toPatch(form, original), {});
  assert.deepEqual(toPatch({ ...form, city: 'Mumbai', note: '' }, original), { city: 'Mumbai', note: '' });
});

test('editing: a saved budget the bands do not name is kept, and cannot be dropped', () => {
  const original = saved({ budgetMinPaise: 1, budgetMaxPaise: 77_000_00 });
  const form = fromRequirement(original);
  assert.equal(form.budgetBand, 'saved');
  assert.ok(!bandsFor(form).some((band) => band.id === 'all'));
  assert.deepEqual(toPatch(form, original), {});
  const openEnded = requirementErrors({ ...form, budgetBand: '2.5cr-plus' }, original);
  assert.match(openEnded.budgetBand ?? '', /upper limit/);
});

test('editing: a saved area cannot be cleared', () => {
  const original = saved({ areaMinSqft: 900 });
  const errors = requirementErrors({ ...fromRequirement(original), areaMin: '' }, original);
  assert.match(errors.areaMin ?? '', /cannot be cleared/);
});

test('editing: a ceiling-only budget replaces a saved floor with zero', () => {
  const original = saved({ budgetMinPaise: 5_000_000_00, budgetMaxPaise: 10_000_000_00 });
  const patch = toPatch({ ...fromRequirement(original), budgetBand: 'under-50l' }, original);
  assert.deepEqual(patch, { budgetMinPaise: 0, budgetMaxPaise: 5_000_000_00 });
});

test('a plot asks for no bedrooms or furnishing, and answers left from another kind are not sent', () => {
  const plot = toRequest(draft({ propertyTypes: ['plot'], bedrooms: ['2'], furnishing: ['unfurnished'] }));
  assert.equal('bedrooms' in plot, false);
  assert.equal('furnishing' in plot, false);
  assert.deepEqual(toRequest(draft({ propertyTypes: ['plot', 'villa'], bedrooms: ['2'] })).bedrooms, [2]);
  const office = toRequest(draft({ propertyTypes: ['commercial_office'], bedrooms: ['2'], furnishing: ['unfurnished'] }));
  assert.equal('bedrooms' in office, false);
  assert.deepEqual(office.furnishing, ['unfurnished']);
});

test('editing: a saved plot with bedrooms and furnishing from before loses both', () => {
  const original = saved({ propertyTypes: ['plot'], bedrooms: [2], furnishing: ['unfurnished'] });
  assert.deepEqual(toPatch(fromRequirement(original), original), { bedrooms: [], furnishing: [] });
});
