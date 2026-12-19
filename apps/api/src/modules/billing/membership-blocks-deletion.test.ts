import assert from 'node:assert/strict';
import test from 'node:test';

import { AccountDeletionService } from '../identity/account-deletion.service.js';

function build(hasLiveMembership: boolean) {
  return new AccountDeletionService(
    { requireUser: async () => ({ id: 'u1' }) } as never,
    { findSellerId: async () => null } as never,
    {
      countOpenOrders: async () => 0,
      unpaidSellerBalancePaise: async () => 0,
      unpaidAgentRupees: async () => 0,
      hasLiveMembership: async () => hasLiveMembership,
      erasers: [],
    } as never,
  );
}

test('a membership that is still charging blocks deleting the account', async () => {
  const check = await build(true).check('token');

  assert.equal(check.canDelete, false);
  assert.equal(check.blockers[0]?.kind, 'membership');
});

test('no live membership, no block', async () => {
  assert.deepEqual(await build(false).check('token'), { canDelete: true, blockers: [] });
});
