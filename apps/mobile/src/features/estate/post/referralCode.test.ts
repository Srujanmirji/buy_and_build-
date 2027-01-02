import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { ReferralCodeCheck } from '@buybuild/contracts/types';
import { startRequest } from '@buybuild/utils/listing-form/post-draft';
import { EMPTY_DRAFT } from '@buybuild/utils/listing-form/post-property';
import { asksReferralCode, createReferralChecks, withKeptCode } from './referralCode.ts';

const answering = (answer: ReferralCodeCheck) => {
  const asked: string[] = [];
  const ask = createReferralChecks(async (code) => {
    asked.push(code);
    return answer;
  });
  return { ask, asked };
};

describe('a referral code', () => {
  test('is asked of an agent or builder, until the draft is on the server', () => {
    assert.equal(asksReferralCode({ role: 'agent', serverId: '' }), true);
    assert.equal(asksReferralCode({ role: 'builder', serverId: '' }), true);
    assert.equal(asksReferralCode({ role: 'owner', serverId: '' }), false);
    assert.equal(asksReferralCode({ role: 'agent', serverId: 'draft-1' }), false);
  });

  test('a good one names the agent, and is asked about once however it is typed', async () => {
    const { ask, asked } = answering({ isUsable: true, agentName: 'Raj Patil' });
    assert.deepEqual(await ask(' raj8412 '), { kind: 'valid', agentName: 'Raj Patil' });
    await ask('RAJ8412');
    assert.deepEqual(asked, ['RAJ8412']);
  });

  test('a refused one says why and what to do, and can be asked about again', async () => {
    const { ask, asked } = answering({ isUsable: false, reason: 'own_code' });
    assert.deepEqual(await ask('RAJ8412'), {
      kind: 'refused',
      message: 'You cannot use your own referral code. Change it or clear it to go on.',
    });
    await ask('RAJ8412');
    assert.equal(asked.length, 2);
  });

  test('leaving the field and Next share one request', async () => {
    const { ask, asked } = answering({ isUsable: false, reason: 'unknown_code' });
    const [left, next] = await Promise.all([ask('NOPE1234'), ask('NOPE1234')]);
    assert.equal(left?.kind, 'refused');
    assert.equal(next, left);
    assert.equal(asked.length, 1);
  });

  test('a check that failed refuses nothing, and neither does an empty field', async () => {
    const ask = createReferralChecks(() => Promise.reject(new Error('No connection')));
    assert.equal(await ask('RAJ8412'), null);
    assert.equal(await ask('  '), null);
  });

  test('comes back with a resumed draft, so a draft started in its place carries it too', () => {
    const agent = {
      ...EMPTY_DRAFT,
      role: 'agent' as const,
      agentMandate: 'authorized_agent' as const,
      serverId: 'draft-1',
    };
    const resumed = withKeptCode(agent, [
      { id: 'other', referralCode: 'OTHER123' },
      { id: 'draft-1', referralCode: 'RAJ8412' },
    ]);
    assert.equal(resumed.referralCode, 'RAJ8412');
    assert.equal(startRequest(resumed).referralCode, 'RAJ8412');
    assert.equal(withKeptCode(agent, [{ id: 'draft-1', referralCode: null }]).referralCode, '');
  });
});
