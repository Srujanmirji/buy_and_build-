import assert from 'node:assert/strict';
import test from 'node:test';

import { ENQUIRY_DAILY_CAP, RevealsService } from './reveals.service.js';

const PROJECT = { code: 'PRJ-2026-123456', name: 'Sky Gardens', ownerUserId: 'builder-1' };
const MESSAGE = 'Is a 3 BHK on a high floor still available?';
const NOW = new Date('2026-11-27T10:00:00Z');

const NO_BLOCKS = { isBlocked: async () => false as const, blockedBy: async () => [] };

function buildService(
  options: {
    project?: typeof PROJECT | null;
    outcome?: 'already_sent' | 'daily_limit';
    blockedPairs?: string[];
    /** The kind of block: a `contact` one is refused outright, `elsewhere` only for something new. */
    blockPlace?: 'elsewhere';
    listing?: boolean;
    agent?: boolean;
  } = {},
) {
  const sent: Array<Record<string, unknown>> = [];
  const notices: unknown[] = [];
  const statusCalls: string[] = [];

  const directory = (codes: string[]) => ({
    async findContactSubject() {
      return options.project === undefined ? PROJECT : options.project;
    },
    async listCodesPostedBy() {
      return codes;
    },
  });

  const repository = {
    async findPhone() {
      return '+919845000009';
    },
    async sendEnquiry(input: Record<string, unknown> & { onSent?: (tx: unknown) => Promise<unknown> }) {
      sent.push(input);
      if (options.outcome) return { ok: false as const, reason: options.outcome };
      await input.onSent?.('tx');
      return { ok: true as const };
    },
    async listReceived() {
      return [
        {
          id: 'r1',
          subjectType: 'project' as const,
          subjectCode: PROJECT.code,
          subjectName: PROJECT.name,
          buyerName: 'Asha',
          buyerPhone: '+919845000001',
          revealedAt: new Date('2026-11-20T09:00:00Z'),
          status: 'called' as const,
          note: null,
        },
      ];
    },
    async listReceivedEnquiries() {
      return [
        {
          id: 'e1',
          subjectType: 'project' as const,
          subjectCode: PROJECT.code,
          subjectName: PROJECT.name,
          buyerName: null,
          buyerPhone: '+919845000002',
          createdAt: new Date('2026-11-25T09:00:00Z'),
          message: MESSAGE,
          status: 'new' as const,
          note: null,
        },
      ];
    },
    async setReceivedStatus() {
      statusCalls.push('reveal');
      return false;
    },
    async setEnquiryStatus() {
      statusCalls.push('enquiry');
      return true;
    },
  };

  const listing = options.listing
    ? { findContactSubject: async () => ({ ...PROJECT, shareWithAgents: false }), listCodesPostedBy: async () => [] }
    : directory([]);
  const subjects = { listing, provider: directory([]), project: directory([PROJECT.code]) };
  const notifications = {
    async record(tx: unknown, notice: unknown) {
      notices.push({ tx, notice });
      return 'n1';
    },
  };

  return {
    service: new RevealsService(repository as never, subjects, notifications as never, {
      ...NO_BLOCKS,
      // "owner>buyer": the owner has blocked the buyer.
      isBlocked: async (owner: string, other: string) =>
        (options.blockedPairs ?? []).includes(`${owner}>${other}`) && (options.blockPlace ?? ('contact' as const)),
    }, { isRegisteredProfessional: async () => options.agent ?? false }, { monthlyRevealAllowance: async () => 5 }),
    sent,
    notices,
    statusCalls,
  };
}

const ask = (overrides: Partial<{ subjectType: string; subjectCode: string; message: string; userId: string }> = {}) => ({
  userId: 'buyer-1',
  subjectType: 'project',
  subjectCode: PROJECT.code,
  message: MESSAGE,
  now: NOW,
  ...overrides,
});

test('sends a trimmed enquiry for free and tells the builder, never the buyer’s details', async () => {
  const { service, sent, notices } = buildService();

  const result = await service.enquire(ask({ message: `  ${MESSAGE}  ` }));

  assert.deepEqual(result, { subjectType: 'project', subjectCode: PROJECT.code, name: PROJECT.name });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].message, MESSAGE);
  assert.equal(sent[0].subjectName, PROJECT.name);
  assert.equal(sent[0].dailyCap, ENQUIRY_DAILY_CAP);
  assert.deepEqual(sent[0].since, new Date('2026-11-26T10:00:00Z'), 'the cap counts the last 24 hours');
  assert.equal(notices.length, 1);
  const notice = (notices[0] as { notice: { userId: string; kind: string; body: string } }).notice;
  assert.equal(notice.userId, 'builder-1');
  assert.equal(notice.kind, 'enquiry_received');
  assert.ok(!notice.body.includes(MESSAGE), 'the message stays behind sign-in');
});

test('refuses a message that is too short or too long, before looking anything up', async () => {
  const { service, sent } = buildService();
  await assert.rejects(service.enquire(ask({ message: ' hi ' })), { code: 'INVALID_MESSAGE' });
  await assert.rejects(service.enquire(ask({ message: 'x'.repeat(1001) })), { code: 'INVALID_MESSAGE' });
  assert.equal(sent.length, 0);
});

test('only projects and listings take messages', async () => {
  const { service } = buildService();
  await assert.rejects(service.enquire(ask({ subjectType: 'provider' })), { code: 'INVALID_SUBJECT' });
});

test('an unpublished or unknown project is not found', async () => {
  const { service, sent } = buildService({ project: null });
  await assert.rejects(service.enquire(ask()), { code: 'SUBJECT_NOT_FOUND' });
  assert.equal(sent.length, 0);
});

test('a builder cannot enquire about their own project', async () => {
  const { service, sent } = buildService();
  await assert.rejects(service.enquire(ask({ userId: 'builder-1' })), { code: 'OWN_SUBJECT' });
  assert.equal(sent.length, 0);
});

test('a second enquiry about the same project, or one over the daily cap, is refused', async () => {
  await assert.rejects(buildService({ outcome: 'already_sent' }).service.enquire(ask()), {
    code: 'ENQUIRY_ALREADY_SENT',
  });
  await assert.rejects(buildService({ outcome: 'daily_limit' }).service.enquire(ask()), {
    code: 'ENQUIRY_DAILY_LIMIT',
  });
});

test('the builder’s leads hold reveals and enquiries together, newest first', async () => {
  const { service } = buildService();

  const leads = await service.received('builder-1');

  assert.deepEqual(
    leads.map((lead) => [lead.id, lead.kind, lead.message]),
    [
      ['e1', 'enquiry', MESSAGE],
      ['r1', 'reveal', null],
    ],
  );
  assert.equal(leads[0].revealedAt, '2026-11-25T09:00:00.000Z');
});

test('a status on an enquiry is saved on the enquiry', async () => {
  const { service, statusCalls } = buildService();
  await service.setLeadStatus('builder-1', '11111111-1111-4111-8111-111111111111', { status: 'called' });
  assert.deepEqual(statusCalls, ['reveal', 'enquiry']);
});

test('a buyer the builder blocked cannot enquire, is told nothing about the block, and the builder hears nothing', async () => {
  const { service, sent, notices } = buildService({ blockedPairs: ['builder-1>buyer-1'] });
  await assert.rejects(service.enquire(ask()), (error: Error & { code?: string }) => {
    assert.equal(error.code, 'CONTACT_UNAVAILABLE');
    assert.doesNotMatch(error.message, /block/i);
    return true;
  });
  assert.equal(sent.length, 0);
  assert.equal(notices.length, 0);
});

test('a block is one way: the builder blocking someone else does not stop this buyer', async () => {
  const { service, sent } = buildService({ blockedPairs: ['buyer-1>builder-1'] });
  await service.enquire(ask());
  assert.equal(sent.length, 1);
});

test('a blocked agent on a no-agents listing gets the answer a reveal gives, not the agent refusal', async () => {
  const listing = ask({ subjectType: 'listing' });
  await assert.rejects(buildService({ listing: true, agent: true }).service.enquire(listing), {
    code: 'OWNER_PREFERS_NO_AGENTS',
  });
  const blocked = buildService({ listing: true, agent: true, blockedPairs: ['builder-1>buyer-1'], blockPlace: 'elsewhere', outcome: 'already_sent' });
  await assert.rejects(blocked.service.enquire(listing), { code: 'ENQUIRY_ALREADY_SENT' });
  assert.equal(blocked.sent[0]!.refuseNew, true);
});
