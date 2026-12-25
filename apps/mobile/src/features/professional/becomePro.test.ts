import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import { offersApplication } from './becomePro.ts';

const APPLIED = { referenceNumber: 'AG-1', status: 'draft' } as AgentApplicationStatus;

test('the way in is offered only to someone known to have no application', () => {
  assert.equal(offersApplication('buyer', null), true);
  // Not read yet, or would not load: nothing is claimed.
  assert.equal(offersApplication('buyer', undefined), false);
  assert.equal(offersApplication('buyer', APPLIED), false);
});

test('an account that is already an agent is not asked to apply', () => {
  assert.equal(offersApplication('agent', null), false);
});
