import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isUpdateRequired, noteFailure, storeLink, subscribe } from './updateRequired.ts';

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

const PLAY = 'https://play.google.com/store/apps/details?id=in.buynbuild.app';

test('each phone is sent to its own store', () => {
  assert.deepEqual(storeLink('android', '', PLAY), { label: 'Open the Play Store', url: PLAY });
  assert.deepEqual(storeLink('ios', '6740000000', PLAY), {
    label: 'Open the App Store',
    url: 'https://apps.apple.com/app/id6740000000',
  });
});

test('an iPhone app id that is not known yet gives no link, never a guessed one or Google Play', () => {
  for (const id of ['', '  ', 'TODO', 'id6740000000', '12/../x']) assert.equal(storeLink('ios', id, PLAY), null, id);
  assert.equal(storeLink(undefined, '6740000000', PLAY), null);
});
