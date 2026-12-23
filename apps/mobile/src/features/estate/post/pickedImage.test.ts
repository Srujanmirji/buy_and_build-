import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickPhotos } from '@buybuild/utils/listing-form/post-photos';
import { documentProblem } from './documents.ts';
import { exportedImage } from './pickedImage.ts';

const MB = 1024 * 1024;
const picked = (uri: string, mimeType: string, fileSize: number) => ({ uri, mimeType, fileSize });

test('Android: the file is described as the picker wrote it, not as the original was', () => {
  for (const [asset, mimeType] of [
    [picked('file:///cache/a.jpeg', 'image/heic', 2 * MB), 'image/jpeg'],
    // Named .webp, but the bytes inside are a JPEG.
    [picked('file:///cache/a.webp', 'image/webp', 2 * MB), 'image/jpeg'],
    [picked('file:///cache/a.png', 'image/png', 2 * MB), 'image/png'],
    [picked('file:///cache/a.jpeg', 'image/jpeg', 12 * MB), 'image/jpeg'],
  ] as const) {
    const file = exportedImage(asset, 'android');
    assert.deepEqual(file, { uri: asset.uri, mimeType, size: null });
    assert.equal(pickPhotos([{ ...file, type: file.mimeType }], 0, 20, 'photos').kept.length, 1);
    assert.equal(documentProblem(file), null);
  }
});

test('iPhone: the picker already describes the copy it made', () => {
  assert.deepEqual(exportedImage(picked('file:///a.jpg', 'image/jpeg', 12 * MB), 'ios'), {
    uri: 'file:///a.jpg',
    mimeType: 'image/jpeg',
    size: 12 * MB,
  });
  assert.deepEqual(exportedImage({ uri: 'file:///a.jpg' }, 'ios'), { uri: 'file:///a.jpg', mimeType: 'image/jpeg', size: null });
});
