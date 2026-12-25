import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXPERT_ROLE_SPECIALIZATIONS } from '@buybuild/contracts/expert-roles';
import { zExpertType } from '@buybuild/contracts/schemas';
import { EXPERT_ROLES, findRole } from './expertRoles.ts';

const lower = (words: readonly string[]) => words.map((word) => word.toLowerCase());
const known = new Set(lower([...zExpertType.options, ...EXPERT_ROLE_SPECIALIZATIONS]));

test('every filter sends a word an expert can be saved under, and one the server can split', () => {
  for (const role of EXPERT_ROLES) {
    assert.ok(known.has(role.term.toLowerCase()), role.term);
    assert.ok(!role.term.includes(','), role.term);
  }
});

test('every role the server has no expert type for is offered', () => {
  const offered = new Set(lower(EXPERT_ROLES.map((role) => role.term)));
  for (const role of EXPERT_ROLE_SPECIALIZATIONS) assert.ok(offered.has(role.toLowerCase()), role);
});

test('the seventeen kinds are each found by their own id', () => {
  assert.equal(EXPERT_ROLES.length, 17);
  assert.equal(new Set(EXPERT_ROLES.map((role) => role.id)).size, 17);
  assert.equal(findRole('tax')?.term, 'Tax Consultants');
  assert.equal(findRole('nonsense'), undefined);
});
