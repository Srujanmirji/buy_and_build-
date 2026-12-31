import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { PhotoUnreadError } from './photoCopies.ts';
import {
  cameraOptions,
  canTakePhoto,
  leftOutWords,
  photoFailedWords,
  pickFailedWords,
} from './photoFrom.ts';

test('the camera takes one still photo, compressed as a picked one is', () => {
  const library = {
    mediaTypes: ['images'] as ['images'],
    allowsMultipleSelection: true,
    selectionLimit: 4,
    quality: 0.5,
    exif: false,
  };
  assert.deepEqual(cameraOptions(library), { mediaTypes: ['images'], quality: 0.5, exif: false });
});

test('a camera that fails is not blamed on the photo library', () => {
  assert.match(pickFailedWords('camera'), /camera/i);
  assert.doesNotMatch(pickFailedWords('camera'), /library/i);
  assert.doesNotMatch(pickFailedWords('library'), /camera/i);
});

test('photos the phone would not hand over: says none were added, and does not blame only the connection', () => {
  const words = pickFailedWords('library');
  assert.match(words, /none were added/);
  assert.match(words, /damaged/);
  // One kept only in iCloud, while offline, fails in the same way.
  assert.match(words, /connection/);
});

test('some photos left out: how many, why it may be, and that the others were added', () => {
  assert.equal(leftOutWords('library', 0, 3), '');
  assert.equal(
    leftOutWords('library', 1, 3),
    '1 photo could not be read and was left out. It may be damaged, or a kind of file this phone cannot open. The other 3 were added.',
  );
  assert.equal(
    leftOutWords('library', 2, 1),
    '2 photos could not be read and were left out. They may be damaged, or a kind of file this phone cannot open. The other one was added.',
  );
});

test('every photo left out: says none were added, and words for one fit one', () => {
  assert.match(
    leftOutWords('library', 3, 0),
    /^None of the 3 photos could be read, so none were added\./,
  );
  assert.equal(leftOutWords('library', 1, 0), photoFailedWords('library', new PhotoUnreadError()));
  assert.equal(leftOutWords('camera', 1, 0), photoFailedWords('camera', new PhotoUnreadError()));
});

test('where one photo is chosen, the words are about one', () => {
  const unread = photoFailedWords('library', new PhotoUnreadError());
  const notHandedOver = photoFailedWords('library', new Error());
  for (const words of [unread, notHandedOver]) {
    assert.match(words, /^That photo could not be read/);
    assert.match(words, /damaged/);
    assert.doesNotMatch(words, /none|without it|camera/);
  }
  // The phone already had the photo that could not be prepared.
  assert.doesNotMatch(unread, /connection|online/);
  assert.match(notHandedOver, /connection/);
});

test('a photo that was taken but cannot be read is not called a camera that failed', () => {
  assert.match(photoFailedWords('camera', new PhotoUnreadError()), /you took could not be read/);
  assert.equal(photoFailedWords('camera', new Error()), pickFailedWords('camera'));
});

test('the build asks for the camera in words, never for the microphone, and nothing blocks CAMERA', () => {
  const { expo } = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8'));
  const [, picker] = expo.plugins.find(
    (plugin: unknown) => Array.isArray(plugin) && plugin[0] === 'expo-image-picker',
  );
  for (const words of [picker.cameraPermission, picker.photosPermission]) {
    assert.match(words, /listing/);
    assert.match(words, /work/);
    assert.match(words, /verification/);
  }
  assert.equal(picker.microphonePermission, false);
  assert.ok(!expo.android.blockedPermissions.includes('android.permission.CAMERA'));
});

test('the camera is not offered below Android 10, where the picker also wants a storage permission we block', () => {
  for (const version of [24, 28]) assert.equal(canTakePhoto('android', version), false);
  assert.equal(canTakePhoto('android', 29), true);
  assert.equal(canTakePhoto('ios', '17.0'), true);
});

test('the Android build says a camera is optional, so Play does not hide the app from devices without one', () => {
  const { expo } = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8'));
  assert.ok(expo.plugins.includes('./plugins/camera-optional.js'));
  const { cameraOptional } = createRequire(import.meta.url)('../../plugins/camera-optional.js');
  const kept = { $: { 'android:name': 'android.hardware.touchscreen' } };
  const made = cameraOptional(cameraOptional({ 'uses-feature': [kept] }));
  assert.deepEqual(made['uses-feature'], [
    kept,
    { $: { 'android:name': 'android.hardware.camera', 'android:required': 'false' } },
    { $: { 'android:name': 'android.hardware.camera.autofocus', 'android:required': 'false' } },
  ]);
});
