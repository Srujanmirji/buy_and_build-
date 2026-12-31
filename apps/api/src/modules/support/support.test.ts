import assert from 'node:assert/strict';
import test from 'node:test';

import { SUPPORT_TOPICS } from '@buybuild/contracts/support-topics';

import { MAX_TICKETS_PER_HOUR, SupportService } from './support.service.js';
import type { NewTicket } from './support.repository.js';

const TICKET = {
  name: 'Rajesh Kumar',
  email: 'Rajesh@Example.IN',
  phone: '+919845012345',
  category: 'Payments & Pricing',
  priority: 'urgent',
  message: 'My order was charged twice and only one arrived.',
};

function buildService(recentCount = 0) {
  let stored: NewTicket | undefined;

  const repository = {
    async create(input: NewTicket) {
      stored = input;
      return { ticketCode: input.ticketCode, status: 'open', createdAt: new Date() };
    },
    async countRecentByEmail() {
      return recentCount;
    },
    async listForReview() {
      return [];
    },
    async respond(input: Record<string, unknown>) {
      return { id: 't1', ticketCode: 'BNB-HELP-1', status: input.status, responseNote: input.responseNote };
    },
  };

  return { service: new SupportService(repository as never), stored: () => stored };
}

test('stores the message, and only then hands out a reference', async () => {
  // The form used to invent "#TICKET-483920" after a 600ms wait and throw the
  // message away, so the number was proof of nothing.
  const { service, stored } = buildService();

  const result = await service.open(TICKET, null, 'BNB-HELP-2026-1');

  assert.equal(result.ticketCode, 'BNB-HELP-2026-1');
  assert.equal(stored()?.message, TICKET.message);
  assert.equal(stored()?.ticketCode, 'BNB-HELP-2026-1');
});

test('a signed-out visitor can still ask for help', async () => {
  // The person who most needs support is often the one who cannot sign in.
  const { service, stored } = buildService();

  await service.open(TICKET, null, 'BNB-HELP-2026-1');

  assert.equal(stored()?.userId, null);
});

test('ties the ticket to an account when there is one', async () => {
  const { service, stored } = buildService();

  await service.open(TICKET, 'user-1', 'BNB-HELP-2026-1');

  assert.equal(stored()?.userId, 'user-1');
});

test('lowercases the email so one person is one person', async () => {
  const { service, stored } = buildService();

  await service.open(TICKET, null, 'BNB-HELP-2026-1');

  assert.equal(stored()?.email, 'rajesh@example.in');
});

test('refuses a message too short to act on', async () => {
  const { service, stored } = buildService();

  await assert.rejects(
    () => service.open({ ...TICKET, message: 'help' }, null, 'BNB-HELP-2026-1'),
    /a little more/i,
  );
  assert.equal(stored(), undefined, 'nothing may be written when it is refused');
});

test('refuses an address that cannot be replied to', async () => {
  const { service } = buildService();

  for (const email of ['', 'not-an-email', 'a@b', 'a b@c.in', `${'a'.repeat(250)}@b.in`]) {
    await assert.rejects(
      () => service.open({ ...TICKET, email }, null, 'BNB-HELP-2026-1'),
      /email address/i,
      `must refuse ${email}`,
    );
  }
});

test('stops one address opening an unlimited number of tickets', async () => {
  // The endpoint is public by necessity, so this is what stands between it and
  // a script.
  const { service } = buildService(MAX_TICKETS_PER_HOUR);

  await assert.rejects(() => service.open(TICKET, null, 'BNB-HELP-2026-1'), /several tickets/i);
});

test('every topic the forms offer is stored as it was chosen', async () => {
  for (const category of SUPPORT_TOPICS) {
    const { service, stored } = buildService();
    await service.open({ ...TICKET, category }, null, 'BNB-HELP-1');
    assert.equal(stored()?.category, category);
  }
});

test('refuses a topic it does not know, rather than filing it as something else', async () => {
  // "Seller Account" used to be saved as "General Query", and nobody could tell.
  const { service, stored } = buildService();

  for (const category of ['Seller Account', '<script>alert(1)</script>']) {
    await assert.rejects(() => service.open({ ...TICKET, category }, null, 'BNB-HELP-1'), {
      code: 'UNKNOWN_TOPIC',
    });
  }
  assert.equal(stored(), undefined);
});

test('a message sent with no topic is a general query', async () => {
  const { service, stored } = buildService();

  await service.open({ ...TICKET, category: undefined }, null, 'BNB-HELP-1');

  assert.equal(stored()?.category, 'General Query');
});

test('treats any priority but urgent as standard', async () => {
  const { service, stored } = buildService();

  await service.open({ ...TICKET, priority: 'drop everything' }, null, 'BNB-HELP-1');

  assert.equal(stored()?.priority, 'standard');
});

test('will not mark a ticket answered without saying what was said', async () => {
  // Otherwise the queue reports someone handled while they are still waiting.
  const { service } = buildService();

  await assert.rejects(
    () => service.respond({ id: 't1', status: 'answered', note: '   ', adminUserId: 'admin-1' }),
    /what you told them/i,
  );
});

test('closing without a note is allowed, because spam exists', async () => {
  const { service } = buildService();

  const saved = await service.respond({ id: 't1', status: 'closed', note: '', adminUserId: 'admin-1' });

  assert.equal(saved.status, 'closed');
  assert.equal(saved.responseNote, null);
});

test('refuses a status that is not a decision', async () => {
  const { service } = buildService();

  await assert.rejects(
    () => service.respond({ id: 't1', status: 'deleted', note: 'x', adminUserId: 'admin-1' }),
    /answer the ticket/i,
  );
});

test('refuses a phone box holding far more than a phone number', async () => {
  const { service, stored } = buildService();
  await assert.rejects(service.open({ ...TICKET, phone: '9'.repeat(61) }, null, 'BNB-HELP-2026-1'), {
    code: 'INVALID_PHONE',
  });
  assert.equal(stored(), undefined);

  const two = '+91 98450 12345 / +91 98450 12346 (after 6pm)';
  await service.open({ ...TICKET, phone: two }, null, 'BNB-HELP-2026-1');
  assert.equal(stored()?.phone, two);
});
