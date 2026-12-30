import assert from 'node:assert/strict';
import { test } from 'node:test';
import { zListingAmenity } from '@buybuild/contracts/schemas';
import { AMENITIES, amenityGroups, groupPatch, groupTicks, lockInDigits, powerBackupValue, rulesHeading, ruleChoices, waterOptions } from './amenities.ts';
import { alsoAllowedPatch, alsoAllowedTicks } from './post-living.ts';
import { EMPTY_DRAFT, stepErrors, type OwnerListingDraft } from './post-property.ts';
import { timeText } from './post-inputs.ts';

test('land may have no water supply; a building always has one of three', () => {
  assert.deepEqual(waterOptions('apartment').map((option) => option.value), ['corporation', 'borewell', 'both']);
  assert.equal(waterOptions('plot').at(-1)?.value, 'none');
});

test("a rental's rules are named by kind, and a commercial lock-in runs to three digits", () => {
  assert.equal(rulesHeading('apartment'), 'House rules');
  assert.equal(rulesHeading('pg'), 'PG rules');
  assert.equal(rulesHeading('commercial_shop'), 'Lease rules');
  assert.equal(rulesHeading(''), 'Lease rules');
  assert.equal(lockInDigits('commercial'), 3);
  assert.equal(lockInDigits('residential'), 2);
  assert.deepEqual(ruleChoices('Allowed', 'Not allowed'), [
    { value: 'yes', label: 'Allowed' },
    { value: 'no', label: 'Not allowed' },
  ]);
});

test('"Also allowed" changes only its own ticks: pets and visitors asked elsewhere stay', () => {
  const draft = { ...EMPTY_DRAFT, allowedInHouse: ['pets', 'smoking'] } as OwnerListingDraft;
  assert.deepEqual(alsoAllowedTicks(draft), ['smoking']);
  assert.deepEqual(alsoAllowedPatch(draft, ['drinking']), { allowedInHouse: ['pets', 'drinking'] });
});

test("a PG's typed gate time must be HH:MM", () => {
  const pg: OwnerListingDraft = { ...EMPTY_DRAFT, role: 'owner', propertyType: 'pg', category: 'pg', isOwner: true };
  assert.equal(timeText('22h30x'), '22:30');
  assert.equal(timeText('22:30:15'), '22:30');
  assert.equal(stepErrors('amenities', { ...pg, gateClosesAt: '22:30' }).gateClosesAt, undefined);
  assert.equal(stepErrors('amenities', { ...pg, gateClosesAt: '' }).gateClosesAt, undefined);
  assert.match(stepErrors('amenities', { ...pg, gateClosesAt: '2230' }).gateClosesAt ?? '', /HH:MM/);
});

test('a group changes only its own ticks, and power backup None is remembered without a key', () => {
  const [group] = amenityGroups('apartment');
  assert.ok(group);
  const own = group.options[0]!.value;
  const other = 'not_in_this_group';
  assert.deepEqual(groupTicks(group, [other, own]), [own]);
  assert.deepEqual(groupPatch(group, [own, other], []), [other]);
  assert.equal(powerBackupValue([], true), 'none');
  assert.equal(powerBackupValue([], false), '');
});

test('the amenity keys the form offers are the keys the API takes', () => {
  // The API refuses any other, so free text cannot be posted as an amenity.
  assert.deepEqual(Object.keys(AMENITIES), zListingAmenity.options);
});
