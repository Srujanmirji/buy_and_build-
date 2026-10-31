import assert from 'node:assert/strict';
import test from 'node:test';

import { cleanOfficeName, localitiesFrom } from './locality-names.js';

test('strips the office type, with or without dots', () => {
  assert.equal(cleanOfficeName('Vidyanagar S.O'), 'Vidyanagar');
  assert.equal(cleanOfficeName('Navanagar B.O'), 'Navanagar');
  assert.equal(cleanOfficeName('Hubli H.O'), 'Hubli');
  assert.equal(cleanOfficeName('Mumbai G.P.O.'), 'Mumbai');
  assert.equal(cleanOfficeName('Keshwapur SO'), 'Keshwapur');
});

test('drops the town in brackets', () => {
  assert.equal(cleanOfficeName('Gokul S.O (Dharwad)'), 'Gokul');
});

test('title-cases a name given in capitals, and leaves deliberate spelling alone', () => {
  assert.equal(cleanOfficeName('DESHPANDE NAGAR S.O'), 'Deshpande Nagar');
  assert.equal(cleanOfficeName('K.C.Park S.O'), 'K.C.Park');
  assert.equal(cleanOfficeName('KIADB Belur B.O'), 'KIADB Belur');
});

test('keeps a name that merely ends in the same letters', () => {
  assert.equal(cleanOfficeName('Gadag Bheemso'), 'Gadag Bheemso');
});

test('gives nothing for a name that is only a suffix', () => {
  assert.equal(cleanOfficeName('S.O'), null);
});

test('one pincode becomes distinct localities in alphabetical order', () => {
  assert.deepEqual(
    localitiesFrom(['Vidyanagar S.O', 'Gokul Road S.O', 'VIDYANAGAR B.O', 'Akshay Colony B.O']),
    ['Akshay Colony', 'Gokul Road', 'Vidyanagar'],
  );
});
