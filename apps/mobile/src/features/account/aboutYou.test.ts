import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aboutYouProblem } from './aboutYou.ts';

const FULL = { fullName: 'Asha', email: '', city: 'Hubballi', pincode: '580020' };

test('each problem names the field it sits under', () => {
  assert.equal(aboutYouProblem(FULL), null);
  assert.equal(aboutYouProblem({ ...FULL, fullName: 'A' })?.field, 'fullName');
  assert.equal(aboutYouProblem({ ...FULL, city: ' ' })?.field, 'city');
  assert.equal(aboutYouProblem({ ...FULL, pincode: '58' })?.field, 'pincode');
  assert.equal(aboutYouProblem({ ...FULL, email: 'asha@' })?.field, 'email');
});
