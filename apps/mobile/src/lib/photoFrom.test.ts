import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cameraOptions, canTakePhoto, pickFailedWords } from './photoFrom.ts';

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
  assert.match(pickFailedWords('library'), /photo library/);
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
