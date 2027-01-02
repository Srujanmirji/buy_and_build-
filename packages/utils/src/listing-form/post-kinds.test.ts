import { asksBedroomsFor, asksFurnishingFor } from './post-property.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_PG_ROOMS, addPgRoom, newPgRoom } from './post-property.ts';
import { roomBedsProblem } from './post-living.ts';
import { MAX_TAGS, tagView, withTickedTags, withTypedTag } from './post-branches.ts';
import { percentText } from './post-inputs.ts';

const SUGGESTIONS = ['Office', 'Clinic'];

test('a typed percent keeps digits and a point, six characters at most', () => {
  assert.equal(percentText('7.5 %'), '7.5');
  assert.equal(percentText('12.3456789'), '12.345');
});

test('a room with beds out of range says so on the room; blank is fine', () => {
  assert.equal(roomBedsProblem({ totalBeds: '' }), undefined);
  assert.equal(roomBedsProblem({ totalBeds: '12' }), undefined);
  assert.equal(roomBedsProblem({ totalBeds: '0' }), 'Enter 1 to 500, or leave it empty.');
  assert.equal(roomBedsProblem({ totalBeds: '501' }), 'Enter 1 to 500, or leave it empty.');
});

test('rooms are added twin first, then single, up to the cap, each with its own id', () => {
  const first = addPgRoom([]);
  assert.equal(first[0]?.sharing, '2');
  const second = addPgRoom(first);
  assert.equal(second[1]?.sharing, '1');
  assert.notEqual(second[0]?.id, second[1]?.id);
  const full = Array.from({ length: MAX_PG_ROOMS }, () => newPgRoom());
  assert.equal(addPgRoom(full).length, MAX_PG_ROOMS);
});

test('a room gets an id even where there is no crypto, as on the app', () => {
  const real = globalThis.crypto;
  Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
  try {
    const a = newPgRoom();
    const b = newPgRoom();
    assert.match(a.id, /^room-/);
    assert.notEqual(a.id, b.id);
  } finally {
    Object.defineProperty(globalThis, 'crypto', { value: real, configurable: true });
  }
});

test('tags: a suggestion in any case ticks it; the poster’s own are kept apart', () => {
  const view = tagView(['office', 'Bakery'], SUGGESTIONS);
  assert.deepEqual(view.shown, ['Office', 'Bakery']);
  assert.deepEqual(view.custom, ['Bakery']);
  assert.equal(view.limit, undefined);
});

test('tags: typing a suggestion ticks it in its own spelling; blank adds nothing', () => {
  assert.deepEqual(withTypedTag(['Bakery'], SUGGESTIONS, ' clinic '), ['Bakery', 'Clinic']);
  assert.deepEqual(withTypedTag(['Bakery'], SUGGESTIONS, 'bakery'), ['Bakery']);
  assert.deepEqual(withTypedTag(['Bakery'], SUGGESTIONS, '  '), ['Bakery']);
});

test('tags: at the limit nothing more is added, and the form says why', () => {
  const full = Array.from({ length: MAX_TAGS }, (_, i) => `Tag ${i}`);
  assert.equal(tagView(full, SUGGESTIONS).limit, `Up to ${MAX_TAGS}. Remove one to add another.`);
  assert.equal(withTypedTag(full, SUGGESTIONS, 'One more').length, MAX_TAGS);
});

test('tags: a tick goes at the end and an untick keeps the order; at the limit the new tick is dropped', () => {
  assert.deepEqual(withTickedTags(['Bakery', 'office'], SUGGESTIONS, ['Office', 'Clinic']), ['Bakery', 'Office', 'Clinic']);
  assert.deepEqual(withTickedTags(['Bakery', 'Office', 'Clinic'], SUGGESTIONS, ['Clinic']), ['Bakery', 'Clinic']);
  const full = Array.from({ length: MAX_TAGS }, (_, i) => `Tag ${i}`);
  assert.deepEqual(withTickedTags(full, SUGGESTIONS, ['Office']), full);
});

test('bedrooms are asked when a picked kind has them, or none is picked yet', () => {
  assert.equal(asksBedroomsFor([]), true);
  assert.equal(asksBedroomsFor(['apartment']), true);
  assert.equal(asksBedroomsFor(['plot', 'villa']), true);
  assert.equal(asksBedroomsFor(['plot', 'commercial_shop', 'pg']), false);
});

test('furnishing is asked for anything built, not for land alone', () => {
  assert.equal(asksFurnishingFor([]), true);
  assert.equal(asksFurnishingFor(['commercial_office']), true);
  assert.equal(asksFurnishingFor(['pg']), true);
  assert.equal(asksFurnishingFor(['plot', 'villa']), true);
  assert.equal(asksFurnishingFor(['plot', 'agricultural']), false);
});
