import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isUpdateRequired, noteFailure, subscribe } from './updateRequired.ts';

test('only the API refusing this version asks for an update, and then for good', () => {
  let told = 0;
  const stop = subscribe(() => {
    told += 1;
  });

  noteFailure({ status: 426 });
  noteFailure({ status: 400, code: 'APP_UPDATE_REQUIRED' });
  noteFailure({ status: 503 });
  assert.equal(isUpdateRequired(), false);
  assert.equal(told, 0);

  noteFailure({ status: 426, code: 'APP_UPDATE_REQUIRED' });
  noteFailure({ status: 426, code: 'APP_UPDATE_REQUIRED' });
  assert.equal(isUpdateRequired(), true);
  assert.equal(told, 1);

  stop();
});
