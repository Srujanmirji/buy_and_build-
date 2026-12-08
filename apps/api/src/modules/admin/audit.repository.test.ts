import assert from 'node:assert/strict';
import test from 'node:test';

import { AuditRepository } from './audit.repository.js';

test('a failed audit write does not fail the action, but is logged in full', async () => {
  // The action it describes has already happened, so throwing would invite the
  // admin to repeat it. The log keeps the row so it can be written back.
  const database = {
    insert: () => ({
      values: async () => {
        throw new Error('connection reset');
      },
    }),
  };
  const logged: Array<Record<string, unknown>> = [];
  const audit = new AuditRepository(
    database as never,
    {
      error: (context: Record<string, unknown>) => void logged.push(context),
    } as never,
  );
  const entry = {
    action: 'listing.approve',
    actorUserId: 'admin-1',
    subjectId: 'L1',
    subjectType: 'listing',
  };

  await audit.record(entry);

  assert.equal(logged.length, 1);
  assert.deepEqual(logged[0]!.auditEntry, entry);
  assert.match(String(logged[0]!.err), /connection reset/);
});
