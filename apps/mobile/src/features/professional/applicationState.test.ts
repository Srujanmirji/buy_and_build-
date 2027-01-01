import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import {
  applicationState,
  applicationSteps,
  isRegisteredProfessional,
} from './applicationState.ts';

const application = (status: string): AgentApplicationStatus => ({
  referenceNumber: 'AG-1',
  status,
  agentType: 'independent_agent',
  primaryCity: null,
  submittedAt: null,
  reviewerFeedback: null,
});

test('each status has the website’s title, and only the ones the applicant can act on have an action', () => {
  assert.equal(applicationState({ status: 'approved' }).title, 'You are a Buy N Build agent');
  assert.equal(applicationState({ status: 'rejected' }).action?.label, 'Apply again');
  assert.equal(
    applicationState({ status: 'more_info_required' }).action?.path,
    '/agent/onboarding',
  );
  assert.equal(applicationState({ status: 'submitted' }).action, undefined);
  assert.equal(applicationState({ status: 'approved' }).action?.path, '/agent/dashboard');
});

test('a status the app does not know reads as under review, not as approved', () => {
  const state = applicationState({ status: 'something_new' });
  assert.equal(state.title, 'Under review');
  assert.equal(state.tone, 'progress');
});

test('any application, in any status, makes the account a registered professional', () => {
  for (const status of ['draft', 'rejected', 'approved'])
    assert.equal(isRegisteredProfessional(application(status)), true);
  assert.equal(isRegisteredProfessional(null), false);
  assert.equal(isRegisteredProfessional(undefined), false);
});

test('a registered professional cannot go on as Owner, but can as agent or builder', async () => {
  const { ownerRoleProblem } = await import('./applicationState.ts');
  assert.match(ownerRoleProblem('owner', application('rejected')) ?? '', /agent or builder/);
  assert.equal(ownerRoleProblem('agent', application('rejected')), null);
  assert.equal(ownerRoleProblem('builder', application('approved')), null);
  assert.equal(ownerRoleProblem('owner', null), null);
  assert.equal(ownerRoleProblem('owner', undefined), null);
  assert.match(ownerRoleProblem('owner', null, 'agent') ?? '', /agent or builder/);
  assert.equal(ownerRoleProblem('owner', null, 'buyer'), null);
  assert.equal(ownerRoleProblem('agent', null, 'agent'), null);
});

test('the steps follow the status, and a decided application has none', () => {
  const states = (status: string) =>
    applicationSteps(application(status)).map((step) => step.state);
  assert.deepEqual(states('submitted'), ['done', 'now', 'later']);
  assert.deepEqual(states('more_info_required'), ['done', 'stuck', 'later']);
  assert.deepEqual(states('professional_review'), ['done', 'done', 'now']);
  assert.deepEqual(states('approved'), []);
  assert.deepEqual(states('something_new'), []);
});

test('an approved agent is told that points come from other people’s properties', () => {
  assert.equal(
    applicationState({ status: 'approved' }).copy,
    'You earn points when a property someone else posts with your code passes review.',
  );
});
