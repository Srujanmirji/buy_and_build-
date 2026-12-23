import assert from 'node:assert/strict';
import test from 'node:test';

import { AuditRepository } from './audit.repository.js';

test('a failed audit write does not fail the action, but is logged without the phone number', async () => {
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
    action: 'user.staff_roles_changed',
    actorUserId: 'admin-1',
    detail: { phone: '+919845012345', before: ['moderator'], after: [] },
    subjectId: 'user-7',
    subjectType: 'user',
  };

  await audit.record(entry);

  assert.equal(logged.length, 1);
  // Who it was about is still known, by id; their number stays out of the log.
  assert.deepEqual(logged[0]!.auditEntry, { ...entry, detail: { before: ['moderator'], after: [] } });
  assert.equal(entry.detail.phone, '+919845012345', 'the caller’s entry is left as it was');
  assert.match(String(logged[0]!.err), /connection reset/);
});
