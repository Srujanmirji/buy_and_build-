import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickPhotos } from '@buybuild/utils/listing-form/post-photos';
import { documentProblem } from './documents.ts';
import { exportedImage, PICK_FAILED } from './pickedImage.ts';

const MB = 1024 * 1024;

test('Android: the copy has no size yet, so it is checked as it uploads', () => {
  for (const mimeType of ['image/jpeg', 'image/png']) {
    const file = exportedImage({ uri: 'file:///cache/a', mimeType, fileSize: undefined });
    assert.deepEqual(file, { uri: 'file:///cache/a', mimeType, size: null });
    assert.equal(pickPhotos([{ ...file, type: file.mimeType }], 0, 20, 'photos').kept.length, 1);
    assert.equal(documentProblem(file), null);
  }
});

test('iPhone: the picker already describes the copy it made', () => {
  assert.deepEqual(exportedImage({ uri: 'file:///a.jpg', mimeType: 'image/jpeg', fileSize: 12 * MB }), {
    uri: 'file:///a.jpg',
    mimeType: 'image/jpeg',
    size: 12 * MB,
  });
  assert.deepEqual(exportedImage({ uri: 'file:///a.jpg' }), { uri: 'file:///a.jpg', mimeType: 'image/jpeg', size: null });
});

test('a video that cannot be read may be damaged, not only out of reach', () => {
  assert.match(PICK_FAILED, /video/);
  assert.match(PICK_FAILED, /damaged/);
  assert.match(PICK_FAILED, /connection/);
});
