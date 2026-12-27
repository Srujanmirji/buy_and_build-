import assert from 'node:assert/strict';
import test from 'node:test';
import { bedsLine, includedValue, openedRooms, roomLine } from './summaries.ts';

test('what is included names what was counted, in the list order, plural past one', () => {
  assert.equal(includedValue({ light: 14, wardrobe: 4 }), 'Lights, wardrobes');
  assert.equal(includedValue({ bed: 1, wardrobe: 1 }), 'Bed, wardrobe');
  assert.equal(includedValue({ curtains: 3 }), 'Curtains');
});

test('a long list is cut at two, and nothing counted says nothing', () => {
  assert.equal(includedValue({ fan: 2, light: 1, sofa: 1, tv: 1 }), 'Fans, light + 2 more');
  assert.equal(includedValue({ fan: 0 }), '');
  assert.equal(includedValue({}), '');
});

test('short names in capitals keep them', () => {
  assert.equal(includedValue({ fan: 1, tv: 2 }), 'Fan, TVs');
});

test('a closed PG room reads in one line, saying only what was answered', () => {
  assert.equal(roomLine({ sharing: '3', totalBeds: '9', beds: '2' }), 'Triple sharing, 9 beds, 2 free');
  assert.equal(roomLine({ sharing: '1', totalBeds: '1', beds: '' }), 'Single room, 1 bed');
  assert.equal(roomLine({ sharing: '2', totalBeds: '', beds: '0' }), 'Twin sharing, 0 free');
});

test('a room with a problem opens, and stays open once the problem is mended', () => {
  const rooms = [
    { id: 'a', totalBeds: '' },
    { id: 'b', totalBeds: '0' },
  ];
  const first = new Set(['a']);
  const wrong = openedRooms(first, rooms, false);
  assert.deepEqual([...wrong], ['a', 'b']);
  const mended = openedRooms(wrong, [rooms[0]!, { id: 'b', totalBeds: '9' }], false);
  assert.equal(mended, wrong);
});

test('a refused Save opens every room, and nothing to add gives the same set back', () => {
  const rooms = [
    { id: 'a', totalBeds: '' },
    { id: 'b', totalBeds: '' },
  ];
  const first = new Set(['a']);
  assert.equal(openedRooms(first, rooms, false), first);
  const refused = openedRooms(first, rooms, true);
  assert.deepEqual([...refused], ['a', 'b']);
  assert.equal(openedRooms(refused, rooms, false), refused);
});

test('the beds are added up only when every room has said them', () => {
  assert.equal(bedsLine([{ totalBeds: '8', beds: '3' }, { totalBeds: '14', beds: '2' }]), '22 beds in all, 5 free');
  assert.equal(bedsLine([{ totalBeds: '1', beds: '' }]), '1 bed in all');
  assert.equal(bedsLine([{ totalBeds: '8', beds: '3' }, { totalBeds: '', beds: '' }]), '');
});
