import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_FLOOR_PLANS,
  MAX_PHOTOS,
  PHOTO_FAILED_HOLD,
  PHOTO_UPLOADING_HOLD,
  REFUSED_FILE_WORDS,
  fileRefusal,
  photoHold,
  pickPhotos,
  uploadProgress,
} from './post-photos.ts';

const jpeg = (size: number | null = 1000) => ({ type: 'image/jpeg', size });

test('a pick keeps JPEG, PNG and WebP under 8 MB, up to the room left, and says what it left out', () => {
  const heic = { type: 'image/heic', size: 10 };
  const huge = jpeg(9 * 1024 * 1024);
  const picked = pickPhotos([jpeg(), heic, huge, jpeg(null)], 0, MAX_PHOTOS, 'photos');
  assert.equal(picked.kept.length, 2);
  assert.equal(picked.problem, 'Some files were skipped: photos must be JPEG, PNG or WebP, under 8 MB.');
  const full = pickPhotos([jpeg(), jpeg(), jpeg()], MAX_FLOOR_PLANS - 1, MAX_FLOOR_PLANS, 'floor plans');
  assert.equal(full.kept.length, 1);
  assert.equal(full.problem, `Up to ${MAX_FLOOR_PLANS} floor plans — the rest were left out.`);
  assert.deepEqual(pickPhotos([jpeg()], 0, MAX_PHOTOS, 'photos'), { kept: [jpeg()], problem: '' });
});

test('progress is said per photo, and a hold says why the step cannot be left', () => {
  assert.equal(uploadProgress([]), '');
  assert.equal(uploadProgress([{ status: 'uploaded' }, { status: 'uploading' }, { status: 'waiting' }]), 'Uploading: 1 of 3 uploaded.');
  assert.equal(uploadProgress([{ status: 'uploaded' }, { status: 'failed' }]), '1 did not upload. Retry, or remove it to go on.');
  assert.equal(uploadProgress([{ status: 'uploaded' }, { status: 'uploaded' }]), 'All 2 uploaded.');
  assert.equal(photoHold([{ status: 'uploaded' }]), '');
  assert.equal(photoHold([{ status: 'uploading' }, { status: 'failed' }]), PHOTO_FAILED_HOLD);
  assert.equal(photoHold([{ status: 'waiting' }]), PHOTO_UPLOADING_HOLD);
});

test('a file that can never go up is told apart from a fault that may pass', () => {
  assert.equal(fileRefusal('MEDIA_UNREADABLE', 'Server words.'), 'Server words.');
  assert.equal(fileRefusal('PAYLOAD_TOO_LARGE', 'Shorten the text.'), 'That file is too large. Choose a smaller one.');
  for (const [code, words] of REFUSED_FILE_WORDS) assert.equal(fileRefusal(code, ' '), words, code);
  for (const code of ['STORAGE_QUOTA_EXCEEDED', 'UPLOAD_INCOMPLETE', 'RATE_LIMITED', '', null, undefined]) {
    assert.equal(fileRefusal(code, 'Server words.'), null, String(code));
  }
});
