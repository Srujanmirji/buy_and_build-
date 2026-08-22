import assert from 'node:assert/strict';
import test from 'node:test';

import { SellerService } from './seller.service.js';
import type { NewSellerApplication } from './seller.repository.js';

const FULL_APPLICATION = {
  selling: { selectedTypes: ['materials'], materialSubRole: 'Wholesaler' },
  identity: {
    fullName: 'Robert Sterling',
    aadhaarNumber: '1234 5678 4921',
    panNumber: 'ABCDE1234F',
    residentialAddress: 'Flat 402, Gokul Road, Hubballi',
    documents: { aadhaarProof: { name: 'Aadhaar_Front.pdf' } },
  },
  business: { businessName: 'Sterling Materials LLP', gstin: '29AAAAA0000A1Z5' },
  bank: { accountNumber: '9876543210008890', ifscCode: 'HDFC0000123', accountHolderName: 'Sterling' },
  declarations: { accurateInfo: true },
};

function buildService() {
  let stored: NewSellerApplication | undefined;

  const repository = {
    async findForUser() {
      return null;
    },
    async listForReview() {
      return [];
    },
    async submit(input: NewSellerApplication) {
      stored = input;
      return { ...input, status: 'submitted', reviewerFeedback: null } as never;
    },
  };

  return { service: new SellerService(repository as never), stored: () => stored };
}

test('stores only the last four digits of an Aadhaar number', async () => {
  const { service, stored } = buildService();

  await service.submit(FULL_APPLICATION, 'user-1', 'BNB-SELLER-1');

  assert.equal(stored()?.aadhaarLast4, '4921');
  assert.equal(
    JSON.stringify(stored()).includes('12345678'),
    false,
    'the full Aadhaar must appear nowhere in what is stored',
  );
});

test('stores only the last four digits of a bank account', async () => {
  // Seller payouts do not exist, so a full account number would be something
  // valuable that nothing reads.
  const { service, stored } = buildService();

  await service.submit(FULL_APPLICATION, 'user-1', 'BNB-SELLER-1');

  assert.equal(stored()?.bankAccountLast4, '8890');
  assert.equal(JSON.stringify(stored()).includes('9876543210'), false);
});

test('keeps no uploaded document anywhere', async () => {
  // There is no file storage, so a document reference would point at nothing.
  const { service, stored } = buildService();

  await service.submit(FULL_APPLICATION, 'user-1', 'BNB-SELLER-1');

  assert.equal(JSON.stringify(stored()).includes('Aadhaar_Front.pdf'), false);
});

test('refuses to let an applicant set their own status', async () => {
  const { service, stored } = buildService();

  await service.submit(
    { ...FULL_APPLICATION, status: 'approved', userId: 'someone-else' } as never,
    'user-1',
    'BNB-SELLER-1',
  );

  assert.equal(stored()?.userId, 'user-1', 'must use the signed-in account, not the body');
  assert.equal((stored() as unknown as Record<string, unknown>).status, undefined);
});

test('drops an identity number smuggled into a free-form section', async () => {
  const { service, stored } = buildService();

  await service.submit(
    {
      ...FULL_APPLICATION,
      business: { businessName: 'X', ownerPanNumber: 'ABCDE1234F', aadhaarCopy: '123456784921' },
    },
    'user-1',
    'BNB-SELLER-1',
  );

  assert.equal(JSON.stringify(stored()?.wizardData).includes('ABCDE1234F'), false);
  assert.equal(JSON.stringify(stored()?.wizardData).includes('123456784921'), false);
});

test('refuses an application that sells nothing', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.submit({ selling: { selectedTypes: [] } }, 'user-1', 'BNB-SELLER-1'),
    /at least one/i,
  );
});

test('ignores a seller type it does not offer', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.submit({ selling: { selectedTypes: ['weapons'] } }, 'user-1', 'BNB-SELLER-1'),
    /at least one/i,
  );
});

test('refuses a GSTIN that is not 15 characters', async () => {
  const { service } = buildService();

  await assert.rejects(
    () =>
      service.submit(
        { ...FULL_APPLICATION, business: { gstin: '29AAAAA' } },
        'user-1',
        'BNB-SELLER-1',
      ),
    /15 characters/,
  );
});

test('refuses a malformed IFSC rather than storing it', async () => {
  const { service } = buildService();

  await assert.rejects(
    () =>
      service.submit(
        { ...FULL_APPLICATION, bank: { ifscCode: 'NOTANIFSC' } },
        'user-1',
        'BNB-SELLER-1',
      ),
    /valid IFSC/,
  );
});

test('drops a masked PAN instead of storing the mask', async () => {
  // "XXXXX1234X" is what the browser shows once a PAN has been entered. There
  // is nothing in it worth keeping.
  const { service, stored } = buildService();

  await service.submit(
    { ...FULL_APPLICATION, identity: { panNumber: 'XXXXX1234X' } },
    'user-1',
    'BNB-SELLER-1',
  );

  assert.equal(stored()?.panNumber, null);
});
