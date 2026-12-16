import assert from 'node:assert/strict';
import { test } from 'node:test';

import { matchesSignature } from './media-signature.js';
import { AUDIO_EXTENSION_FOR, VIDEO_EXTENSION_FOR } from './storage.service.js';

const MP4 = Buffer.from('\0\0\0\x18ftypisom', 'latin1');
const WEBM = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81]);
const VALID: Record<string, Buffer[]> = {
  'video/mp4': [MP4],
  'audio/mp4': [Buffer.from('\0\0\0\x1cftypM4A ', 'latin1')],
  'video/webm': [WEBM],
  'audio/webm': [WEBM],
  'audio/mpeg': [Buffer.from('ID3\x04'), Buffer.from([0xff, 0xfb, 0x90]), Buffer.from([0xff, 0xe3])],
};

test('every type that can be uploaded in pieces has a signature', () => {
  assert.deepEqual(Object.keys(VALID).sort(), [...VIDEO_EXTENSION_FOR.keys(), ...AUDIO_EXTENSION_FOR.keys()].sort());
});

for (const [type, heads] of Object.entries(VALID)) {
  test(`${type}: accepts its own signature, refuses junk and too-short input`, () => {
    for (const head of heads) assert.equal(matchesSignature(type, head), true);
    assert.equal(matchesSignature(type, Buffer.alloc(16, 0x01)), false);
    assert.equal(matchesSignature(type, Buffer.from('<html><script>')), false);
    assert.equal(matchesSignature(type, Buffer.alloc(0)), false);
    assert.equal(matchesSignature(type, heads[0].subarray(0, 1)), false);
  });
}

test('one family’s signature does not pass as another, and an unknown type never passes', () => {
  assert.equal(matchesSignature('video/webm', MP4), false);
  assert.equal(matchesSignature('video/mp4', WEBM), false);
  assert.equal(matchesSignature('audio/mpeg', MP4), false);
  assert.equal(matchesSignature('audio/mpeg', Buffer.from([0xff, 0x1f])), false);
  assert.equal(matchesSignature('text/html', MP4), false);
});
