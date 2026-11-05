import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AgentApplicationsService } from './agent-applications.service.js';

const APPROVED = {
  id: 'app-1',
  referenceNumber: 'AG-2026-0001',
  displayName: 'Asha Realty',
  applicantName: 'Asha',
  primaryCity: 'Dharwad',
  reviewedAt: new Date('2026-10-01T00:00:00Z'),
  bnbVerifiedAt: new Date('2026-11-02T00:00:00Z'),
  bnbVerifiedReason: 'Ten closed deals, office visited.',
};

function build(options: { approved?: boolean; exists?: boolean } = {}) {
  const calls: unknown[] = [];
  const repository = {
    async setDesignation(input: unknown) {
      calls.push(input);
      return options.approved ?? true;
    },
    async findById() {
      return options.exists === false ? null : { id: 'app-1', status: 'submitted' };
    },
    async listApproved() {
      return [APPROVED];
    },
  };
  return { service: new AgentApplicationsService(repository as never, {} as never), calls };
}

test('grants the designation with the reason, for an approved agent', async () => {
  const { service, calls } = build();

  const { agent, reason } = await service.setDesignation({
    id: 'app-1',
    grant: true,
    reason: '  Ten closed deals, office visited.  ',
    adminUserId: 'admin-1',
  });

  assert.equal(reason, 'Ten closed deals, office visited.');
  assert.deepEqual(calls, [{ id: 'app-1', grant: true, reason, adminUserId: 'admin-1' }]);
  assert.equal(agent.bnbVerifiedAt, '2026-11-02T00:00:00.000Z');
});

test('refuses without a real reason, and changes nothing', async () => {
  const { service, calls } = build();

  await assert.rejects(
    () => service.setDesignation({ id: 'app-1', grant: true, reason: 'ok', adminUserId: 'admin-1' }),
    /Write a sentence on why/,
  );
  assert.equal(calls.length, 0);
});

test('refuses an unclear grant-or-revoke', async () => {
  const { service } = build();

  await assert.rejects(
    () => service.setDesignation({ id: 'app-1', grant: 'yes', reason: 'A long enough reason.', adminUserId: 'a' }),
    /grant or revoke/,
  );
});

test('refuses an agent who is not approved', async () => {
  const { service } = build({ approved: false });

  await assert.rejects(
    () => service.setDesignation({ id: 'app-1', grant: true, reason: 'A long enough reason.', adminUserId: 'a' }),
    /Only an approved agent/,
  );
});

test('says so when there is no such application', async () => {
  const { service } = build({ approved: false, exists: false });

  await assert.rejects(
    () => service.setDesignation({ id: 'nope', grant: false, reason: 'A long enough reason.', adminUserId: 'a' }),
    /No such application/,
  );
});
