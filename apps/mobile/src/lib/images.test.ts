import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imageUri, privateImage, smallCopy } from './images.ts';

const BASE = 'https://buynbuild.example';

test('an absolute URL is left alone, base or no base', () => {
  assert.equal(imageUri('https://cdn.example/a.jpg', ''), 'https://cdn.example/a.jpg');
  assert.equal(imageUri('http://cdn.example/a.jpg', BASE), 'http://cdn.example/a.jpg');
});

test('a site-relative path is resolved against the asset origin', () => {
  assert.equal(imageUri('/ultratech.jpg', BASE), 'https://buynbuild.example/ultratech.jpg');
  assert.equal(imageUri('ultratech.jpg', BASE), 'https://buynbuild.example/ultratech.jpg');
});

test('no double slash where the two halves meet', () => {
  assert.equal(imageUri('/a.jpg', 'https://buynbuild.example/'), 'https://buynbuild.example/a.jpg');
});

test('with nowhere to load it from, there is no image rather than a broken one', () => {
  assert.equal(imageUri('/ultratech.jpg', ''), null);
  assert.equal(imageUri(null, BASE), null);
  assert.equal(imageUri(undefined, BASE), null);
  assert.equal(imageUri('', BASE), null);
});

test('an owner’s photo is not asked for before the session is read, then carries it', () => {
  assert.deepEqual(privateImage('/v1/listings/photos/1', null, BASE), { source: null });
  assert.deepEqual(privateImage('/v1/listings/photos/1', 'secret', `${BASE}/`), {
    source: `${BASE}/v1/listings/photos/1`,
    headers: { Authorization: 'Bearer secret' },
  });
});

test('the session never goes to another host', () => {
  for (const url of ['https://cdn.example/a.jpg', `${BASE}.evil.example/a.jpg`]) {
    assert.deepEqual(privateImage(url, 'secret', BASE), { source: url });
  }
  assert.deepEqual(privateImage(null, 'secret', BASE), { source: null });
});

const PHOTO = '/v1/listings/photos/0b9f4f1e-6a53-4f0e-9c1d-2f6a7b8c9d0e';

test('a listing or product photo is asked for as its smaller copy, never the original', () => {
  assert.equal(imageUri(PHOTO, BASE), `${BASE}${PHOTO}?w=1600`);
  assert.equal(imageUri(PHOTO, `${BASE}/`), `${BASE}${PHOTO}?w=1600`);
  assert.equal(imageUri(PHOTO.replace('listings', 'catalogue'), BASE), `${BASE}${PHOTO.replace('listings', 'catalogue')}?w=1600`);
});

test('a video, a bundled picture or another host’s photo has no copies to ask for', () => {
  for (const path of ['/v1/listings/videos/0b9f4f1e-6a53-4f0e-9c1d-2f6a7b8c9d0e', '/villa.jpg']) {
    assert.equal(imageUri(path, BASE), `${BASE}${path}`);
  }
  assert.equal(imageUri(`https://cdn.example${PHOTO}`, BASE), `https://cdn.example${PHOTO}`);
});

test('an address already sized is not sized twice, and still carries the owner’s session', () => {
  const sized = `${BASE}${PHOTO}?w=1600`;
  assert.deepEqual(privateImage(sized, 'secret', BASE), { source: sized, headers: { Authorization: 'Bearer secret' } });
});

test('a thumbnail asks for the 480 copy, and leaves everything else alone', () => {
  assert.equal(smallCopy(imageUri(PHOTO, BASE)), `${BASE}${PHOTO}?w=480`);
  assert.equal(smallCopy(`${BASE}/villa.jpg`), `${BASE}/villa.jpg`);
  assert.equal(smallCopy('file:///picked.jpg'), 'file:///picked.jpg');
  assert.equal(smallCopy(null), null);
});
