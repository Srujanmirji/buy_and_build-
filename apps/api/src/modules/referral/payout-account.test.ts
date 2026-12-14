import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';

import {
  openAccountNumber,
  parsePayoutAccount,
  readPayoutAccountKey,
  sealAccountNumber,
} from './payout-account.js';

const KEY = randomBytes(32);

test('an account number sealed for an agent opens again only for that agent', () => {
  const sealed = sealAccountNumber(KEY, 'BNBASHA1', '001234567890');

  assert.match(sealed, /^v1:/);
  assert.ok(!sealed.includes('001234567890'));
  assert.equal(openAccountNumber(KEY, 'BNBASHA1', sealed), '001234567890');
  // Moved onto another agent's row, it does not open.
  assert.throws(() => openAccountNumber(KEY, 'BNBRAVI2', sealed));
});

test('two seals of the same number differ, so equal numbers cannot be spotted', () => {
  assert.notEqual(
    sealAccountNumber(KEY, 'BNBASHA1', '001234567890'),
    sealAccountNumber(KEY, 'BNBASHA1', '001234567890'),
  );
});

test('a changed byte, the wrong key or an unknown version is refused, never misread', () => {
  const sealed = sealAccountNumber(KEY, 'BNBASHA1', '001234567890');
  const body = Buffer.from(sealed.slice(3), 'base64');
  body[body.length - 1] = (body[body.length - 1] ?? 0) ^ 1;

  assert.throws(() => openAccountNumber(KEY, 'BNBASHA1', `v1:${body.toString('base64')}`));
  assert.throws(() => openAccountNumber(randomBytes(32), 'BNBASHA1', sealed));
  assert.throws(() => openAccountNumber(KEY, 'BNBASHA1', `v2:${sealed.slice(3)}`));
});

test('a genuine tag cut short is refused, though GCM alone would accept it', () => {
  // Sealing nothing leaves just the IV and the 16-byte tag. Keeping only the
  // tag's first 4 bytes still authenticates in Node unless the length is pinned.
  const raw = Buffer.from(sealAccountNumber(KEY, 'BNBASHA1', '').slice(3), 'base64');
  const truncated = raw.subarray(0, 12 + 4).toString('base64');

  assert.throws(() => openAccountNumber(KEY, 'BNBASHA1', `v1:${truncated}`));
});

test('the key is 32 bytes of base64, absent when unset, and a wrong one is an error', () => {
  assert.equal(readPayoutAccountKey({}), null);
  assert.equal(readPayoutAccountKey({ PAYOUT_ACCOUNT_KEY: '  ' }), null);
  assert.deepEqual(readPayoutAccountKey({ PAYOUT_ACCOUNT_KEY: KEY.toString('base64') }), KEY);
  assert.throws(() =>
    readPayoutAccountKey({ PAYOUT_ACCOUNT_KEY: randomBytes(16).toString('base64') }),
  );
});

test('details are tidied, and anything a bank would not accept is refused by name', () => {
  assert.deepEqual(
    parsePayoutAccount({
      accountName: '  Asha   Rao ',
      accountNumber: '0012 3456 7890',
      ifsc: 'hdfc0001234',
    }),
    { accountName: 'Asha Rao', accountNumber: '001234567890', ifsc: 'HDFC0001234' },
  );

  const refusal = (body: Record<string, unknown>) => {
    try {
      parsePayoutAccount(body);
    } catch (error) {
      return (error as { code?: string }).code;
    }
    return 'accepted';
  };
  const good = { accountName: 'Asha Rao', accountNumber: '001234567890', ifsc: 'HDFC0001234' };

  assert.equal(refusal({ ...good, ifsc: 'HDFC1001234' }), 'INVALID_IFSC');
  assert.equal(refusal({ ...good, accountNumber: '12345678' }), 'INVALID_ACCOUNT_NUMBER');
  assert.equal(
    refusal({ ...good, accountNumber: '1234567890123456789' }),
    'INVALID_ACCOUNT_NUMBER',
  );
  assert.equal(refusal({ ...good, accountNumber: '00123456789O' }), 'INVALID_ACCOUNT_NUMBER');
  assert.equal(refusal({ ...good, accountName: 'A' }), 'INVALID_ACCOUNT_NAME');
  // A number typed into the name field would be stored in the clear.
  assert.equal(refusal({ ...good, accountName: 'Asha 001234567890' }), 'INVALID_ACCOUNT_NAME');
  assert.equal(refusal({ ...good, accountNumber: 1234567890 }), 'INVALID_ACCOUNT_NUMBER');
});
