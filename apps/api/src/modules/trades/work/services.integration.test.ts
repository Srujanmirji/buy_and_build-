import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { ServicesRepository } from './services.repository.js';
import { ServicesService } from './services.service.js';
import { ProviderReportsRepository } from '../provider-reports.repository.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { NotificationsRepository } from '../../notifications/notifications.repository.js';

async function setup() {
  const pg = new PGlite({ extensions: { pg_trgm } });
  const db = drizzle(pg);
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../../../db/migrations', import.meta.url)),
  });
  const ids = (
    await pg.query<{ id: string }>(
      `insert into identity.users(phone) values ('+919800009001'),('+919800009002'),('+919800009003') returning id`,
    )
  ).rows.map((r) => r.id);
  const [customer, owner, stranger] = ids as [string, string, string];
  const provider = (
    await pg.query<{ id: string }>(
      `insert into trades.providers(listing_code,posted_by_user_id,business_name,category,city,locality,status,pincode) values ('SRV-TEST',$1,'Local repairs','plumbers','Hubballi','Vidyanagar','published',null) returning id`,
      [owner],
    )
  ).rows[0]!.id;
  const service = new ServicesService(
    new ServicesRepository(db as never),
    new NotificationsService(new NotificationsRepository()),
  );
  return { pg, service, customer, owner, stranger, provider };
}

test('only a chosen provider can quote; acceptance is idempotent and hides the arrival code from providers', async () => {
  const x = await setup();
  try {
    const request = await x.service.request(x.customer, {
      serviceId: 'plumbers',
      providerCodes: ['SRV-TEST'],
      brief: 'Fix a leaking kitchen tap',
      pincode: '580021',
      address: 'House 12, Vidyanagar',
    });
    await assert.rejects(
      x.service.quote(x.stranger, request.id, {
        providerId: x.provider,
        pricePaise: 50000,
        scope: 'Repair tap',
        exclusions: 'New tap',
        materials: 'Customer supplies',
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      }),
    );
    const quote = await x.service.quote(x.owner, request.id, {
      providerId: x.provider,
      pricePaise: 50000,
      scope: 'Repair tap',
      exclusions: 'New tap',
      materials: 'Customer supplies',
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    });
    const key = crypto.randomUUID();
    const job = await x.service.acceptQuote(x.customer, quote.id, key);
    assert.equal((await x.service.acceptQuote(x.customer, quote.id, key)).id, job.id);
    const customer = (await x.service.workspace(x.customer)).jobs[0]!;
    const provider = (await x.service.workspace(x.owner)).jobs[0]!;
    assert.match(customer.arrivalCode!, /^\d{6}$/);
    assert.equal(provider.arrivalCode, null);
    await assert.rejects(x.service.action(x.stranger, job.id, { action: 'complete' }));
    await assert.rejects(x.service.action(x.owner, job.id, { action: 'complete' }));
    assert.equal((await x.service.workspace(x.stranger)).jobs.length, 0);
  } finally {
    await x.pg.close();
  }
});

test('package slots cannot oversell, totals are server-owned and completion/review are customer-only', async () => {
  const x = await setup();
  try {
    const offering = await x.service.offering(x.owner, {
      providerId: x.provider,
      serviceId: 'plumbers',
      title: 'Tap inspection',
      pricePaise: 15000,
      unit: 'visit',
      inclusions: 'Inspect and diagnose the tap',
      pincodes: ['580021'],
    });
    const slot = await x.service.slot(x.owner, offering.id, {
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      endsAt: new Date(Date.now() + 90000000).toISOString(),
      capacity: 1,
    });
    const input = {
      offeringId: offering.id,
      slotId: slot.id,
      quantity: 2,
      pincode: '580021',
      address: 'House 12, Vidyanagar',
      idempotencyKey: crypto.randomUUID(),
    };
    const job = await x.service.book(x.customer, input);
    assert.equal((await x.service.workspace(x.customer)).jobs[0]!.pricePaise, 30000);
    assert.equal((await x.service.book(x.customer, input)).id, job.id);
    await assert.rejects(
      x.service.book(x.stranger, { ...input, idempotencyKey: crypto.randomUUID() }),
    );
    await x.service.action(x.owner, job.id, { action: 'accept' });
    await x.service.action(x.owner, job.id, { action: 'schedule' });
    await x.service.action(x.owner, job.id, { action: 'on_the_way' });
    await x.service.action(x.owner, job.id, { action: 'arrived' });
    await assert.rejects(x.service.action(x.owner, job.id, { action: 'start', code: '000000' }));
    const code = (await x.service.workspace(x.customer)).jobs[0]!.arrivalCode!;
    await x.service.action(x.owner, job.id, { action: 'start', code });
    await x.service.action(x.owner, job.id, { action: 'inspection' });
    await x.service.action(x.owner, job.id, {
      action: 'propose_variation',
      pricePaise: 40000,
      scope: 'Replace damaged fitting',
    });
    await assert.rejects(x.service.action(x.owner, job.id, { action: 'repairing' }));
    await x.service.action(x.customer, job.id, { action: 'approve_variation' });
    await x.service.action(x.owner, job.id, { action: 'repairing' });
    await x.service.action(x.owner, job.id, { action: 'testing' });
    await x.service.action(x.owner, job.id, { action: 'request_completion' });
    await assert.rejects(x.service.review(x.customer, job.id, { rating: 5, body: 'Good repair' }));
    await x.service.action(x.customer, job.id, { action: 'complete' });
    await x.service.review(x.customer, job.id, { rating: 5, body: 'Good repair' });
    await assert.rejects(
      x.service.review(x.customer, job.id, { rating: 5, body: 'Duplicate review' }),
    );
    await x.service.action(x.customer, job.id, { action: 'payment_reported' });
    await x.service.action(x.owner, job.id, { action: 'payment_acknowledged' });
    assert.equal(
      (await x.service.workspace(x.customer)).jobs[0]!.paymentStatus,
      'provider_acknowledged',
    );
  } finally {
    await x.pg.close();
  }
});

test('the service catalogue preserves legacy trades and supports package and quotation niches', async () => {
  const pg = new PGlite({ extensions: { pg_trgm } });
  try {
    await migrate(drizzle(pg), {
      migrationsFolder: fileURLToPath(new URL('../../../../db/migrations', import.meta.url)),
    });
    const categories = await pg.query<{ slug: string }>(
      'select slug from trades.service_categories',
    );
    for (const slug of [
      'architects',
      'plumbers',
      'electricians',
      'contractors',
      'cleaning',
      'appliance_repair',
      'excavation',
    ]) {
      assert.ok(
        categories.rows.some((r) => r.slug === slug),
        slug,
      );
    }
    const definitions = await pg.query<{ mode: string }>(
      'select distinct mode from trades.service_definitions',
    );
    assert.deepEqual(definitions.rows.map((r) => r.mode).sort(), ['contact', 'package', 'quote']);
  } finally {
    await pg.close();
  }
});

async function quotedJob(x: Awaited<ReturnType<typeof setup>>) {
  const request = await x.service.request(x.customer, {
    serviceId: 'plumbers',
    providerCodes: ['SRV-TEST'],
    brief: 'Repair the leaking kitchen tap',
    pincode: '580021',
    address: 'House 12, Vidyanagar',
  });
  const input = {
    providerId: x.provider,
    pricePaise: 50000,
    scope: 'Repair the kitchen tap',
    exclusions: 'New tap',
    materials: 'Customer supplies',
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
  };
  const old = await x.service.quote(x.owner, request.id, input);
  const quote = await x.service.quote(x.owner, request.id, { ...input, pricePaise: 60000 });
  await assert.rejects(x.service.acceptQuote(x.customer, old.id, crypto.randomUUID()));
  return x.service.acceptQuote(x.customer, quote.id, crypto.randomUUID());
}

test('quote revisions freeze the latest terms, scheduling requires dates, and disputes can resume or cancel', async () => {
  const x = await setup();
  try {
    const job = await quotedJob(x);
    assert.equal((await x.service.workspace(x.customer)).jobs[0]!.pricePaise, 60000);
    await assert.rejects(x.service.action(x.owner, job.id, { action: 'schedule' }));
    const startsAt = new Date(Date.now() + 86400000).toISOString(),
      endsAt = new Date(Date.now() + 90000000).toISOString();
    await x.service.action(x.owner, job.id, { action: 'schedule', startsAt, endsAt });
    assert.equal((await x.service.workspace(x.customer)).jobs[0]!.scheduledStart, startsAt);
    // The appointment line is written by the server, so its dates are not
    // contact details and must survive the scrub of the user's own words.
    const { rows } = await x.pg.query<{ detail: string }>(
      `select detail from trades.service_events where job_id = $1 and action = 'schedule'`,
      [job.id],
    );
    assert.ok(rows[0]!.detail.includes(startsAt), rows[0]!.detail);
    await x.service.action(x.customer, job.id, {
      action: 'dispute',
      reason: 'Provider requested a different date',
    });
    await assert.rejects(
      x.service.action(x.owner, job.id, {
        action: 'resolve',
        reason: 'Resume work',
        resolution: 'resume',
      }),
    );
    await x.service.action(
      x.stranger,
      job.id,
      { action: 'resolve', reason: 'Both parties agreed to resume', resolution: 'resume' },
      true,
    );
    assert.equal((await x.service.workspace(x.customer)).jobs[0]!.status, 'scheduled');
    await x.service.action(x.customer, job.id, {
      action: 'dispute',
      reason: 'We cannot agree on the schedule',
    });
    await x.service.action(
      x.stranger,
      job.id,
      { action: 'resolve', reason: 'Both parties agreed to cancel', resolution: 'cancel' },
      true,
    );
    assert.equal((await x.service.workspace(x.customer)).jobs[0]!.status, 'cancelled');
  } finally {
    await x.pg.close();
  }
});

test('project milestones need customer approval and recurring visits keep a dated history', async () => {
  const x = await setup();
  try {
    await x.pg.query("update trades.service_definitions set niche='project' where id='plumbers'");
    const project = await quotedJob(x);
    for (const action of ['site_visit', 'planning', 'milestone_work', 'milestone_review'] as const)
      await x.service.action(x.owner, project.id, { action });
    await assert.rejects(x.service.action(x.owner, project.id, { action: 'milestone_work' }));
    await assert.rejects(x.service.action(x.owner, project.id, { action: 'request_completion' }));
    await x.service.action(x.customer, project.id, { action: 'approve_milestone' });
    await x.service.action(x.owner, project.id, { action: 'request_completion' });
    await x.service.action(x.customer, project.id, { action: 'complete' });
    await x.pg.query("update trades.service_definitions set niche='recurring' where id='plumbers'");
    const recurring = await quotedJob(x);
    await x.service.action(x.owner, recurring.id, {
      action: 'schedule',
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      endsAt: new Date(Date.now() + 90000000).toISOString(),
    });
    for (const action of ['on_the_way', 'arrived'] as const)
      await x.service.action(x.owner, recurring.id, { action });
    const code = (await x.service.workspace(x.customer)).jobs.find(
      (j) => j.id === recurring.id,
    )!.arrivalCode!;
    await x.service.action(x.owner, recurring.id, { action: 'start', code });
    await x.service.action(x.owner, recurring.id, {
      action: 'next_visit',
      reason: 'Next weekly gardening visit',
      startsAt: new Date(Date.now() + 172800000).toISOString(),
      endsAt: new Date(Date.now() + 176400000).toISOString(),
    });
    const next = (await x.service.workspace(x.customer)).jobs.find((j) => j.id === recurring.id)!;
    assert.equal(next.status, 'scheduled');
    assert.notEqual(next.arrivalCode, code);
    assert.ok(next.events.some((e) => e.action === 'next_visit'));
  } finally {
    await x.pg.close();
  }
});

test('private recipient threads and request addresses are isolated before acceptance', async () => {
  const x = await setup();
  try {
    const request = await x.service.request(x.customer, {
      serviceId: 'plumbers',
      providerCodes: ['SRV-TEST'],
      brief: 'Fix a leaking tap, call 9876543210',
      pincode: '580021',
      address: 'Private house 12',
    });
    await x.service.message(x.customer, request.id, {
      providerId: x.provider,
      body: 'Please inspect tomorrow',
    });
    await assert.rejects(
      x.service.message(x.stranger, request.id, { providerId: x.provider, body: 'Intrusion' }),
    );
    const view = (await x.service.workspace(x.owner)).requests[0]!;
    assert.equal(view.address, 'Shared after quote acceptance');
    assert.ok(!JSON.stringify(view).includes('9876543210'));
    assert.equal(view.messages.length, 1);
    assert.equal((await x.service.workspace(x.stranger)).requests.length, 0);
  } finally {
    await x.pg.close();
  }
});

test('recurring bookings sharing an original capacity slot cannot overlap their next visits', async () => {
  const x = await setup();
  try {
    await x.pg.query("update trades.service_definitions set niche='recurring' where id='plumbers'");
    const offering = await x.service.offering(x.owner, {
      providerId: x.provider,
      serviceId: 'plumbers',
      title: 'Weekly visit',
      pricePaise: 15000,
      unit: 'visit',
      inclusions: 'Routine work at the house',
      pincodes: ['580021'],
    });
    const slot = await x.service.slot(x.owner, offering.id, {
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      endsAt: new Date(Date.now() + 90000000).toISOString(),
      capacity: 2,
    });
    const jobs = [];
    for (const customer of [x.customer, x.stranger]) {
      const job = await x.service.book(customer, {
        offeringId: offering.id,
        slotId: slot.id,
        quantity: 1,
        pincode: '580021',
        address: 'Test fixture house',
        idempotencyKey: crypto.randomUUID(),
      });
      jobs.push(job);
      for (const action of ['accept', 'schedule', 'on_the_way', 'arrived'] as const)
        await x.service.action(x.owner, job.id, { action });
      const code = (await x.service.workspace(customer)).jobs.find(
        (j) => j.id === job.id,
      )!.arrivalCode!;
      await x.service.action(x.owner, job.id, { action: 'start', code });
    }
    const next = {
      action: 'next_visit' as const,
      reason: 'Next weekly visit',
      startsAt: new Date(Date.now() + 172800000).toISOString(),
      endsAt: new Date(Date.now() + 176400000).toISOString(),
    };
    await x.service.action(x.owner, jobs[0]!.id, next);
    await assert.rejects(x.service.action(x.owner, jobs[1]!.id, next));
  } finally {
    await x.pg.close();
  }
});

test('arrival-code guessing is locked and notifications are persisted without exposing the code', async () => {
  const x = await setup();
  try {
    const job = await quotedJob(x);
    await x.pg.query("update trades.service_jobs set status='arrived' where id=$1", [job.id]);
    const customer = (await x.service.workspace(x.customer)).jobs[0]!;
    for (let i = 0; i < 5; i++)
      await assert.rejects(x.service.action(x.owner, job.id, { action: 'start', code: '000000' }));
    await assert.rejects(
      x.service.action(x.owner, job.id, { action: 'start', code: customer.arrivalCode! }),
    );
    const notices = await x.pg.query<{ title: string; body: string }>(
      "select title,body from notifications.notifications where kind='service_update'",
    );
    assert.ok(notices.rows.length >= 4);
    assert.ok(!JSON.stringify(notices.rows).includes(customer.arrivalCode!));
    assert.ok(
      !JSON.stringify((await x.service.workspace(x.owner)).jobs[0]).includes('codeAttempts'),
    );
  } finally {
    await x.pg.close();
  }
});

test('a package with contact details in its title, unit or inclusions is refused and not saved', async () => {
  const x = await setup();
  try {
    const base = {
      providerId: x.provider,
      serviceId: 'plumbers',
      title: 'Tap inspection',
      pricePaise: 15000,
      unit: 'visit',
      inclusions: 'Inspect and diagnose the tap',
      pincodes: ['580021'],
    };
    for (const field of ['title', 'unit', 'inclusions'] as const) {
      await assert.rejects(
        x.service.offering(x.owner, { ...base, [field]: 'WhatsApp 98450 12345' }),
        (error: { code?: string }) => error.code === 'CONTACT_DETAILS_IN_LISTING',
        field,
      );
    }
    const { rows } = await x.pg.query(`select id from trades.service_offerings`);
    assert.equal(rows.length, 0);
  } finally {
    await x.pg.close();
  }
});

test('a package saved with a number before the check is shown without it', async () => {
  // Rows written before the refusal existed are scrubbed when read, so no
  // production data has to be rewritten for them to stop leaking.
  const x = await setup();
  try {
    await x.pg.query(
      `insert into trades.service_offerings (provider_id, service_id, title, price_paise, unit, inclusions, pincodes)
       values ($1, 'plumbers', 'Tap fix call 9845012345', 15000, 'visit', 'Mail me at a@b.com', '{580021}')`,
      [x.provider],
    );
    const shown = [
      ...(await x.service.offerings('SRV-TEST')),
      ...(await x.service.workspace(x.owner)).offerings,
    ];
    assert.equal(shown.length, 2);
    for (const offering of shown) {
      assert.equal(offering.title, 'Tap fix call [contact details removed]');
      assert.equal(offering.inclusions, 'Mail me at [contact details removed]');
    }
  } finally {
    await x.pg.close();
  }
});

test('booking a package saved with a number does not copy the number into the job', async () => {
  const x = await setup();
  try {
    const offering = (
      await x.pg.query<{ id: string }>(
        `insert into trades.service_offerings (provider_id, service_id, title, price_paise, unit, inclusions, pincodes)
         values ($1, 'plumbers', 'Tap fix 9845012345', 15000, 'visit', 'WhatsApp 98450 12345', '{580021}')
         returning id`,
        [x.provider],
      )
    ).rows[0]!;
    const slot = await x.service.slot(x.owner, offering.id, {
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      endsAt: new Date(Date.now() + 90000000).toISOString(),
      capacity: 1,
    });
    await x.service.book(x.customer, {
      offeringId: offering.id,
      slotId: slot.id,
      quantity: 1,
      pincode: '580021',
      address: 'House 12, Vidyanagar',
      idempotencyKey: crypto.randomUUID(),
    });
    const scope = (await x.service.workspace(x.customer)).jobs[0]!.scope;
    assert.ok(scope.startsWith('Tap fix [contact details removed]'), scope);
    assert.ok(!scope.replace(/\D/g, '').includes('9845012345'), scope);
  } finally {
    await x.pg.close();
  }
});

test('a customer can send ten service requests a day, counting ones since closed', async () => {
  const x = await setup();
  try {
    const send = (userId: string) =>
      x.service.request(userId, {
        serviceId: 'plumbers',
        providerCodes: ['SRV-TEST'],
        brief: 'Fix a leaking kitchen tap',
        pincode: '580021',
        address: 'House 12, Vidyanagar',
      });
    for (let sent = 0; sent < 10; sent += 1) await send(x.customer);
    await x.pg.query(`update trades.service_requests set status = 'withdrawn'`);

    await assert.rejects(send(x.customer), {
      message: 'You can send 10 service requests a day. Try again tomorrow.',
    });
    const told = await x.pg.query(`select 1 from notifications.notifications`);
    assert.equal(told.rows.length, 10, 'the refused request tells no business');

    // Someone else's limit is their own, and yesterday's requests no longer count.
    await send(x.stranger);
    await x.pg.query(
      `update trades.service_requests set created_at = now() - interval '25 hours' where customer_id = $1`,
      [x.customer],
    );
    await send(x.customer);
  } finally {
    await x.pg.close();
  }
});

test('a request sent again with the same key is the first one, told to each business once', async () => {
  const x = await setup();
  try {
    const input = {
      serviceId: 'plumbers',
      providerCodes: ['SRV-TEST'],
      brief: 'Fix a leaking kitchen tap',
      pincode: '580021',
      address: 'House 12, Vidyanagar',
      preferredDate: '2030-01-15',
    };
    const idempotencyKey = crypto.randomUUID();
    const [first, again] = await Promise.all([
      x.service.request(x.customer, { ...input, idempotencyKey }),
      x.service.request(x.customer, { ...input, idempotencyKey }),
    ]);
    assert.equal(again.id, first.id);
    const count = async (table: string) => (await x.pg.query(`select 1 from ${table}`)).rows.length;
    assert.equal(await count('trades.service_requests'), 1);
    assert.equal(await count('notifications.notifications'), 1);

    // Changed since it was saved: neither a second request nor a silent "sent".
    await assert.rejects(
      x.service.request(x.customer, { ...input, idempotencyKey, brief: 'Replace the whole sink' }),
      { code: 'SERVICE_ACTION_REFUSED' },
    );

    // The key is the sender's own: another customer's matching one is theirs.
    const theirs = await x.service.request(x.stranger, { ...input, idempotencyKey });
    assert.notEqual(theirs.id, first.id);

    // A retry of the tenth request of the day is not an eleventh.
    for (let sent = 1; sent < 10; sent += 1) await x.service.request(x.customer, input);
    assert.equal((await x.service.request(x.customer, { ...input, idempotencyKey })).id, first.id);

    // An app that sends no key keeps working, each send its own request.
    assert.equal(await count('trades.service_requests'), 11);
  } finally {
    await x.pg.close();
  }
});

test('a pause by our team or from reports drops the cached public page', async () => {
  const x = await setup();
  try {
    const forgotten: string[] = [];
    const forget = async (code: string) => void forgotten.push(code);
    const db = drizzle(x.pg) as never;
    const service = new ServicesService(new ServicesRepository(db), undefined, undefined, forget);

    const reviewed = await service.reviewProvider(x.stranger, x.provider, {
      status: 'paused',
      reason: 'Paused while we check it',
    });
    assert.deepEqual(reviewed, { id: x.provider });
    assert.deepEqual(forgotten.splice(0), ['SRV-TEST']);

    await x.pg.query(`update trades.providers set status = 'published' where id = $1`, [
      x.provider,
    ]);
    const reports = new ProviderReportsRepository(db, forget);
    const resolve = (takeDownReason: string | null) =>
      reports.resolve({
        subjectId: x.provider,
        resolution: takeDownReason ? 'actioned' : 'dismissed',
        takeDownReason,
        resolvedBy: x.stranger,
      });
    const report = () =>
      reports.report({
        code: 'SRV-TEST',
        reporterUserId: x.customer,
        reason: 'wrong_info',
        note: null,
      });

    await report();
    await resolve(null);
    assert.deepEqual(forgotten, [], 'dismissing reports leaves the page as it is');
    await report();
    await resolve('Taken down after reports');
    assert.deepEqual(forgotten, ['SRV-TEST']);
  } finally {
    await x.pg.close();
  }
});
