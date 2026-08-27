import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imageUri } from './images.ts';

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
