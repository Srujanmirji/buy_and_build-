import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { StorageService } from '../../../platform/storage/storage.service.js';
import { ServicesRepository } from '../work/services.repository.js';
import { ServicesService } from '../work/services.service.js';
import { ProfessionalsService } from './professionals.service.js';
async function setup() {
  const pg = new PGlite({ extensions: { pg_trgm } });
  const db = drizzle(pg);
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../../../db/migrations', import.meta.url)),
  });
  const users = (
    await pg.query<{ id: string }>(
      "insert into identity.users(phone) values('+919800008001'),('+919800008002'),('+919800008003') returning id",
    )
  ).rows.map((u) => u.id);
  const [customer, owner, stranger] = users as [string, string, string];
  const p = (
    await pg.query<{ id: string }>(
      "insert into trades.providers(listing_code,posted_by_user_id,business_name,category,city,locality,status) values('EXPERT-TEST',$1,'Local Consulting','expert_advisory','Hubballi','Vidyanagar','published') returning id",
      [owner],
    )
  ).rows[0]!;
  const store = new ServicesRepository(db as never);
  const work = new ServicesService(store);
  const experts = new ProfessionalsService(store, work);
  return { pg, store, work, experts, customer, owner, stranger, provider: p.id };
}
const profile = {
  isExpert: true,
  headline: 'Civil design consultations',
  expertTypes: ['Civil Engineer' as const],
  specializations: ['Residential', 'Tax Consultants'],
  languages: ['English'],
  consultationModes: ['video' as const, 'chat' as const],
  credentials: 'Civil engineering experience',
  isActive: true,
};
test('expert ownership and public profile protect private data and consultation fees are genuine', async () => {
  const x = await setup();
  try {
    await assert.rejects(x.experts.saveProfile(x.stranger, x.provider, profile));
    await x.experts.saveProfile(x.owner, x.provider, { ...profile, gender: 'non_binary' });
    await x.experts.saveProfile(x.owner, x.provider, profile);
    assert.equal((await x.experts.settings(x.owner, x.provider)).gender, 'non_binary');
    await assert.rejects(x.experts.settings(x.stranger, x.provider));
    const result = await x.experts.search({ type: 'Civil Engineer' });
    assert.equal(result.total, 1);
    assert.equal('gender' in result.items[0]!.profile, false);
    assert.equal((await x.experts.search({ type: 'TAX CONSULTANTS' })).total, 1);
    assert.equal(result.items[0]!.consultationFeePaise, null);
    assert.equal((await x.experts.search({ type: 'Architect' })).total, 0);
    assert.equal(
      (await x.experts.search({ type: 'Civil Engineer', specialization: 'Residential' })).total,
      1,
    );
    assert.equal(
      (await x.experts.search({ type: 'Civil Engineer', specialization: 'Industrial' })).total,
      0,
    );
    assert.equal(
      (await x.experts.search({ type: 'Architect', specialization: 'Residential' })).total,
      0,
    );
    assert.equal(
      (await x.experts.search({ type: 'Architect,Civil Engineer', city: 'Dharwad,Hubballi' }))
        .total,
      1,
    );
    assert.equal((await x.experts.search({ type: 'Architect,Structural Engineer' })).total, 0);
    assert.equal((await x.experts.search({ minPricePaise: 100 })).total, 0);
    const detail = await x.experts.detail('EXPERT-TEST');
    assert.ok(!JSON.stringify(detail).includes('+919800008002'));
    const item = await x.experts.addPortfolio(x.owner, x.provider, {
      title: 'Residential concept',
      description: 'Original residential planning project',
      imageUrl: '',
      category: 'Residential',
      year: 2026,
      city: 'Hubballi',
    });
    await assert.rejects(x.experts.removePortfolio(x.stranger, item.id));
    await x.experts.removePortfolio(x.owner, item.id);
  } finally {
    await x.pg.close();
  }
});
test('an expert whose role is outside the expert-type list saves it as a specialization and is found by it', async () => {
  // The client's catalogue has roles the API's expert-type list does not
  // (astrologer, tax consultant). They arrive as specializations.
  const x = await setup();
  try {
    await x.experts.saveProfile(x.owner, x.provider, {
      ...profile,
      expertTypes: [],
      specializations: ['Astrologers'],
    });
    assert.equal((await x.experts.search({ type: 'ASTROLOGERS' })).total, 1);
    assert.equal((await x.experts.search({ type: 'Civil Engineer' })).total, 0);
    await assert.rejects(
      x.experts.saveProfile(x.owner, x.provider, {
        ...profile,
        expertTypes: [],
        specializations: [],
      }),
      /Choose an expert type/,
    );
  } finally {
    await x.pg.close();
  }
});
test('free text in specializations is not a role: an expert needs a type or a catalogued role', async () => {
  // A specialization is also whatever the expert types ("Residential"). It must not
  // count as having chosen a role, or the profile reaches the expert search without one.
  const x = await setup();
  try {
    for (const specializations of [
      ['Residential'],
      ['Residential', 'Vastu for new homes'],
      ['astro'],
      // Padded or re-spaced is not the role: the search matches the stored text, so it would never find it.
      [' Tax Consultants'],
      ['Tax  Consultants'],
    ]) {
      await assert.rejects(
        x.experts.saveProfile(x.owner, x.provider, {
          ...profile,
          expertTypes: [],
          specializations,
        }),
        /Choose an expert type/,
        JSON.stringify(specializations),
      );
    }
    assert.equal((await x.experts.search({})).total, 0, 'nothing was saved');

    // A catalogued role is a role however it is cased, and free text beside it is fine.
    await x.experts.saveProfile(x.owner, x.provider, {
      ...profile,
      expertTypes: [],
      specializations: ['Residential', 'tax consultants'],
    });
    assert.equal((await x.experts.search({ type: 'Tax Consultants' })).total, 1);
  } finally {
    await x.pg.close();
  }
});
test('portfolio image upload keeps bytes in shared storage and checks ownership and current URL', async () => {
  const x = await setup();
  const root = await mkdtemp(path.join(tmpdir(), 'bnb-portfolio-'));
  try {
    const storage = new StorageService(root);
    const experts = new ProfessionalsService(x.store, x.work, storage);
    const item = await experts.addPortfolio(x.owner, x.provider, {
      title: 'Residential concept',
      description: 'Original residential planning project',
      imageUrl: '',
      category: 'Residential',
      year: 2026,
      city: 'Hubballi',
    });
    const png = await sharp({
      create: { width: 800, height: 600, channels: 3, background: '#789' },
    })
      .png()
      .toBuffer();
    await assert.rejects(experts.uploadPortfolioImage(x.stranger, item.id, png, 'image/png'));
    const saved = await experts.uploadPortfolioImage(x.owner, item.id, png, 'image/png');
    assert.match(saved.imageUrl, new RegExp(`/v1/services/portfolio/${item.id}/image/`));
    const file = saved.imageUrl.split('/').at(-1)!;
    const data = await experts.portfolioImage(item.id, file);
    assert.equal(data.contentType, 'image/png');
    let size = 0;
    for await (const chunk of data.stream) size += (chunk as Buffer).length;
    assert.ok(size > 0);
    await assert.rejects(experts.portfolioImage(item.id, 'unrelated.png'));
    const card = await experts.portfolioImage(item.id, file, 480);
    assert.equal(card.contentType, 'image/webp');
    card.stream.destroy();
    // A picture from before copies existed is served as it is.
    await storage.remove(`professional_portfolio/${file}`);
    const old = await storage.save('professional_portfolio', png, 'image/png');
    const oldFile = old.key.split('/')[1]!;
    await x.pg.query(`update trades.professional_portfolio set image_url = $1 where id = $2`, [
      `/v1/services/portfolio/${item.id}/image/${oldFile}`,
      item.id,
    ]);
    const whole = await experts.portfolioImage(item.id, oldFile, 480);
    assert.equal(whole.contentType, 'image/png');
    whole.stream.destroy();
    const next = await experts.uploadPortfolioImage(x.owner, item.id, png, 'image/png');
    const nextKey = `professional_portfolio/${next.imageUrl.split('/').at(-1)}`;
    assert.ok((await storage.readSized(nextKey, 1600))?.stream.destroy());
    await experts.removePortfolio(x.owner, item.id);
    assert.equal(await storage.readSized(nextKey, 480), null);
    assert.equal(await storage.readSized(nextKey, 1600), null);
    await assert.rejects(experts.portfolioImage(item.id, file));
  } finally {
    await x.pg.close();
    await rm(root, { recursive: true, force: true });
  }
});
test('remote consultations reserve real slots, isolate sessions and have no physical arrival-code step', async () => {
  const x = await setup();
  try {
    await x.experts.saveProfile(x.owner, x.provider, profile);
    const offering = await x.work.offering(x.owner, {
      providerId: x.provider,
      serviceId: 'expert_civil_engineer',
      title: 'Civil planning consultation',
      pricePaise: 50000,
      unit: 'session',
      inclusions: 'Discuss site plans and requirements',
      pincodes: ['580021'],
    });
    const slot = await x.work.slot(x.owner, offering.id, {
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      endsAt: new Date(Date.now() + 90000000).toISOString(),
      capacity: 1,
    });
    const input = {
      offeringId: offering.id,
      slotId: slot.id,
      mode: 'video' as const,
      notes: 'Discuss a house extension',
      idempotencyKey: crypto.randomUUID(),
    };
    const job = await x.experts.book(x.customer, input);
    assert.equal((await x.experts.book(x.customer, input)).id, job.id);
    await assert.rejects(
      x.experts.book(x.stranger, { ...input, idempotencyKey: crypto.randomUUID() }),
    );
    const view = (await x.work.workspace(x.customer)).jobs[0]!;
    assert.equal(view.pricePaise, 50000);
    assert.equal(view.arrivalCode, null);
    await assert.rejects(x.experts.session(x.stranger, job.id));
    await x.experts.message(x.customer, job.id, 'Please review the plans');
    await x.experts.meeting(x.owner, job.id, 'https://meet.example.com/test-room');
    assert.equal((await x.experts.session(x.customer, job.id)).messages.length, 1);
    assert.equal(
      (await x.experts.session(x.customer, job.id)).meetingUrl,
      'https://meet.example.com/test-room',
    );
    await assert.rejects(x.experts.meeting(x.customer, job.id, 'https://meet.example.com/hijack'));
    await assert.rejects(x.experts.meeting(x.owner, job.id, 'javascript:alert(1)'));
    assert.ok(!JSON.stringify(await x.experts.detail('EXPERT-TEST')).includes('test-room'));
    await x.work.action(x.owner, job.id, { action: 'accept' });
    await x.work.action(x.owner, job.id, { action: 'schedule' });
    await assert.rejects(x.work.action(x.owner, job.id, { action: 'start' }));
    await assert.rejects(x.work.action(x.owner, job.id, { action: 'start_session' }));
    await x.pg.query(
      "update trades.service_jobs set scheduled_start=now()-interval '1 minute', scheduled_end=now()+interval '1 hour' where id=$1",
      [job.id],
    );
    await x.work.action(x.owner, job.id, { action: 'start_session' });
    await x.work.action(x.owner, job.id, { action: 'request_completion' });
    await x.work.action(x.customer, job.id, { action: 'complete' });
  } finally {
    await x.pg.close();
  }
});
test('a consultation booked at a fee that has since changed is refused, and books nothing', async () => {
  const x = await setup();
  try {
    await x.experts.saveProfile(x.owner, x.provider, profile);
    const offering = await x.work.offering(x.owner, {
      providerId: x.provider,
      serviceId: 'expert_civil_engineer',
      title: 'Civil planning consultation',
      pricePaise: 50000,
      unit: 'session',
      inclusions: 'Discuss site plans and requirements',
      pincodes: ['580021'],
    });
    const slot = await x.work.slot(x.owner, offering.id, {
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      endsAt: new Date(Date.now() + 90000000).toISOString(),
      capacity: 1,
    });
    const input = { offeringId: offering.id, slotId: slot.id, mode: 'video' as const };
    await x.work.updateOffering(x.owner, offering.id, { pricePaise: 80000 });

    await assert.rejects(
      x.experts.book(x.customer, {
        ...input,
        expectedPricePaise: 50000,
        idempotencyKey: crypto.randomUUID(),
      }),
      { code: 'PRICE_CHANGED', statusCode: 409 },
    );
    assert.deepEqual((await x.work.workspace(x.customer)).jobs, []);

    await x.experts.book(x.customer, {
      ...input,
      expectedPricePaise: 80000,
      idempotencyKey: crypto.randomUUID(),
    });
    assert.equal((await x.work.workspace(x.customer)).jobs[0]!.pricePaise, 80000);
  } finally {
    await x.pg.close();
  }
});
test('provider enquiries are private, rate limited and reviewable', async () => {
  const x = await setup();
  try {
    const input = {
      name: 'Local Professional',
      phone: '9800008002',
      email: 'professional@example.com',
    };
    const result = await x.experts.enquiry(input);
    assert.ok(result.id);
    await assert.rejects(x.experts.enquiry(input));
    assert.equal((await x.store.enquiries())[0]!.status, 'new');
    await x.experts.reviewEnquiry(x.stranger, result.id, {
      status: 'contacted',
      reason: 'Contact made for onboarding',
    });
    assert.equal((await x.store.enquiries())[0]!.status, 'contacted');
  } finally {
    await x.pg.close();
  }
});
import {
  zProfessionalDetail,
  zProfessionalSettings,
  zExpertSearchResult,
  zServiceSession,
} from '@buybuild/contracts/schemas';

test('inactive profiles remain editable by their owner and all public profile fields scrub phones', async () => {
  const x = await setup();
  try {
    await x.experts.saveProfile(x.owner, x.provider, {
      ...profile,
      languages: ['English 9800008002 9800008002'],
      specializations: ['Call 9800008002'],
      headline: 'Consulting 9800008002',
    });
    await x.experts.addPortfolio(x.owner, x.provider, {
      title: 'Test project',
      description: 'An original test project summary',
      imageUrl: '',
      category: '9800008002',
      city: '9800008002',
      year: 2026,
    });
    const detail = zProfessionalDetail.parse(await x.experts.detail('EXPERT-TEST'));
    assert.ok(!JSON.stringify(detail).includes('9800008002'));
    await x.experts.saveProfile(x.owner, x.provider, { ...profile, isActive: false });
    assert.equal(zProfessionalDetail.parse(await x.experts.detail('EXPERT-TEST')).profile, null);
    const settings = zProfessionalSettings.parse(await x.experts.settings(x.owner, x.provider));
    assert.equal(settings.profile!.isActive, false);
    assert.deepEqual(settings.profile!.expertTypes, ['Civil Engineer']);
    await assert.rejects(x.experts.settings(x.stranger, x.provider));
    assert.equal((await x.experts.search({})).total, 0);
  } finally {
    await x.pg.close();
  }
});
test('expert search filters fees before pagination and generated response schemas validate real data', async () => {
  const x = await setup();
  try {
    await x.experts.saveProfile(x.owner, x.provider, profile);
    const offer = await x.work.offering(x.owner, {
      providerId: x.provider,
      serviceId: 'expert_civil_engineer',
      title: 'Planning consultation',
      pricePaise: 75000,
      unit: 'session',
      inclusions: 'Discuss the proposed plans',
      pincodes: ['580021'],
    });
    assert.ok(offer.id);
    assert.equal(
      zExpertSearchResult.parse(
        await x.experts.search({
          minPricePaise: 70000,
          maxPricePaise: 80000,
          city: 'Hubballi',
          q: 'Civil',
          sort: 'fee_asc',
        }),
      ).total,
      1,
    );
    assert.equal((await x.experts.search({ maxPricePaise: 50000 })).total, 0);
    assert.equal((await x.experts.search({ type: 'Not a real expert type' })).total, 0);
    assert.equal((await x.experts.search({ offset: 12 })).items.length, 0);
    await assert.rejects(
      x.work.request(x.customer, {
        serviceId: 'expert_civil_engineer',
        providerCodes: ['EXPERT-TEST'],
        brief: 'Discuss the proposed house design',
        pincode: '580021',
        address: 'Test fixture house 12',
      }),
    );
    assert.ok(zServiceSession);
  } finally {
    await x.pg.close();
  }
});
import { TradesService } from '../trades.service.js';
import { TradesRepository } from '../trades.repository.js';
test('execution directory separates experts and supports lowest-rated sorting', async () => {
  const x = await setup();
  try {
    await x.pg.query(
      "insert into trades.providers(listing_code,posted_by_user_id,business_name,category,city,locality,status,rating_sum,rating_count) values('LOW-RATING',$1,'Low Rated Plumbing','plumbers','Hubballi','Vidyanagar','published',1,1),('HIGH-RATING',$2,'High Rated Plumbing','plumbers','Hubballi','Vidyanagar','published',5,1)",
      [x.owner, x.stranger],
    );
    const trades = new TradesService(new TradesRepository(drizzle(x.pg) as never));
    const result = await trades.search({ sort: 'lowest_rating' });
    assert.equal(result.total, 2);
    assert.equal(result.items[0]!.listingCode, 'LOW-RATING');
    assert.equal((await trades.search({ category: 'nonexistent-category' })).total, 0);
    assert.equal(
      (await trades.search({ category: 'electricians,plumbers', city: 'Dharwad,Hubballi' })).total,
      2,
    );
  } finally {
    await x.pg.close();
  }
});
test('an expert in a town is found by the district the header picks', async () => {
  const x = await setup();
  try {
    await x.pg.query(
      "insert into geo.pincodes (pincode, district, state) values ('580031', 'DHARWAD', 'KARNATAKA')",
    );
    await x.pg.query("update trades.providers set pincode = '580031' where id = $1", [x.provider]);
    await x.experts.saveProfile(x.owner, x.provider, profile);
    // The expert typed "Hubballi"; the header says "Dharwad", the district it sits in.
    assert.equal((await x.experts.search({ city: 'Dharwad' })).total, 1);
    assert.equal((await x.experts.search({ city: 'Belagavi' })).total, 0);
  } finally {
    await x.pg.close();
  }
});
