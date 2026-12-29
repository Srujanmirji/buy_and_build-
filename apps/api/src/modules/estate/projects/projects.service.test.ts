import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

import express from 'express';
import sharp from 'sharp';

import { StorageService } from '../../../platform/storage/storage.service.js';

import { createProjectsRouter } from './projects.routes.js';
import { ProjectsService, slugify, submitProblem } from './projects.service.js';

const DRAFT = {
  id: 'p1',
  status: 'draft' as const,
  constructionStatus: 'under_construction' as const,
  reraNumber: null as string | null,
  reraState: null as string | null,
  reraVerifiedAt: null as Date | null,
  projectCode: 'PRJ-2026-1',
  postedByUserId: 'u1',
};

const BUILDER = {
  id: 'b1',
  slug: 'acme-homes',
  name: 'Acme Homes',
  description: null,
  logoUrl: null,
  establishedYear: null,
  website: null,
  isVerified: false,
};

function build(
  options: {
    isBuilder?: boolean;
    project?: Partial<typeof DRAFT> | null;
    isMoved?: boolean;
    hasBuilder?: boolean;
    /** The builder changed the registration between the service's read and its write. */
    isEditedMeanwhile?: boolean;
  } = {},
) {
  const calls: {
    status: unknown[];
    checked: unknown[];
    configurations: unknown[];
    notices: unknown[];
    audits: unknown[];
  } = {
    status: [],
    checked: [],
    configurations: [],
    notices: [],
    audits: [],
  };
  const project = options.project === null ? null : { ...DRAFT, ...options.project };
  const repository = {
    async findOwn() {
      return project;
    },
    async setStatus(
      id: string,
      from: unknown,
      to: string,
      extra: { reviewerFeedback?: string | null },
      send?: (tx: unknown, row: unknown) => Promise<void>,
    ) {
      calls.status.push({ id, from, to, extra });
      if (options.isMoved === false) return null;
      const row = { ...project, id, status: to, projectCode: 'PRJ-2026-1', name: 'Sky Gardens', ...extra };
      if (send) await send('tx', row);
      return { row, previousStatus: project?.status ?? 'pending_review' };
    },
    async replaceConfigurations(_id: string, rows: unknown[]) {
      calls.configurations.push(...rows);
    },
    async listConfigurations() {
      return [];
    },
    async listMedia() {
      return [];
    },
    async listSummariesByIds() {
      return [];
    },
    async findSummaryById() {
      return project ? { project, builder: BUILDER } : null;
    },
    async setReraVerified(_id: string, at: Date | null, checked: unknown) {
      calls.checked.push(checked);
      return project && !options.isEditedMeanwhile ? { ...project, reraVerifiedAt: at } : null;
    },
    async setBuilderVerified(id: string, isVerified: boolean) {
      return options.hasBuilder === false ? null : { ...BUILDER, id, isVerified };
    },
    async findMediaFile() {
      return project ? { storageKey: 'projects/x.jpg', status: project.status, postedByUserId: 'u1' } : null;
    },
  };
  const storage = {
    async read() {
      return { stream: null, contentType: 'image/jpeg', sizeBytes: 1 };
    },
  };
  const notifications = {
    async record(tx: unknown, notice: unknown) {
      calls.notices.push({ tx, notice });
      return 'n1';
    },
  };
  const audit = {
    async record(entry: unknown) {
      calls.audits.push(entry);
    },
  };
  const service = new ProjectsService(
    repository as never,
    storage as never,
    async () => options.isBuilder ?? true,
    notifications as never,
    audit,
  );
  return { service, calls };
}

test('nothing still being built goes for review without a RERA number', () => {
  assert.match(submitProblem(DRAFT, 1, 1) ?? '', /RERA/);
  assert.match(submitProblem({ ...DRAFT, constructionStatus: 'upcoming', reraNumber: 'PRM/KA/1' }, 1, 1) ?? '', /RERA/);
  assert.equal(submitProblem({ ...DRAFT, reraNumber: 'PRM/KA/1', reraState: 'Karnataka' }, 1, 1), null);
  assert.equal(submitProblem({ ...DRAFT, constructionStatus: 'ready' }, 1, 1), null);
});

test('a project needs a unit type and a photo to go for review', () => {
  const ready = { ...DRAFT, constructionStatus: 'ready' as const };
  assert.match(submitProblem(ready, 1, 0) ?? '', /unit type/);
  assert.match(submitProblem(ready, 0, 1) ?? '', /photo/);
});

test('only an approved builder representative may run a builder', async () => {
  const { service } = build({ isBuilder: false });
  await assert.rejects(() => service.saveMyBuilder('u1', { name: 'Prestige' }), /approved builder/);
});

test('sending a project back or taking it down needs a reason', async () => {
  const { service, calls } = build();
  await assert.rejects(() => service.moderate('p1', { decision: 'request_changes' }, 'admin-1'), /what to change/);
  await assert.rejects(() => service.moderate('p1', { decision: 'reject', reviewerFeedback: '  ' }, 'admin-1'), /what to change/);
  assert.equal(calls.status.length, 0);
});

test('approving publishes from review only', async () => {
  const { service, calls } = build();
  await service.moderate('p1', { decision: 'approve' }, 'admin-1').catch(() => undefined);
  assert.deepEqual((calls.status[0] as { from: unknown; to: unknown }).from, ['pending_review']);
  assert.equal((calls.status[0] as { to: unknown }).to, 'published');
});

test('a unit type cannot cost less at the top than at the bottom', async () => {
  const { service, calls } = build();
  await assert.rejects(
    () =>
      service.setConfigurations('p1', 'u1', [
        { propertyType: 'apartment', bedrooms: 2, pricePaiseFrom: 6_000_000_00, pricePaiseTo: 5_000_000_00 },
      ]),
    /“to” price/,
  );
  assert.equal(calls.configurations.length, 0);
});

test('a live project cannot be edited around review', async () => {
  const { service } = build({ project: { status: 'pending_review' } as never });
  await assert.rejects(() => service.setConfigurations('p1', 'u1', []), /in review or live/);
});

test('a draft’s images are its poster’s alone', async () => {
  const { service } = build();
  await assert.rejects(() => service.mediaFile('m1', null), /Not found/);
  await assert.rejects(() => service.mediaFile('m1', { id: 'someone-else', staffRoles: [] }), /Not found/);
  assert.equal((await service.mediaFile('m1', { id: 'u1', staffRoles: [] })).contentType, 'image/jpeg');
});

test('staff can load the images of a project in review, others still cannot', async () => {
  const { service } = build({ project: { status: 'pending_review' } as never });
  const moderator = { id: 'mod', staffRoles: ['moderator'] as const };
  const headAdmin = { id: 'boss', staffRoles: ['head_admin'] as const };
  assert.equal((await service.mediaFile('m1', moderator)).contentType, 'image/jpeg');
  assert.equal((await service.mediaFile('m1', headAdmin)).contentType, 'image/jpeg');
  await assert.rejects(() => service.mediaFile('m1', null), /Not found/);
  await assert.rejects(() => service.mediaFile('m1', { id: 'owner-of-another', staffRoles: [] }), /Not found/);
});

test('a published project’s images stay public', async () => {
  const { service } = build({ project: { status: 'published' } as never });
  assert.equal((await service.mediaFile('m1', null)).contentType, 'image/jpeg');
});

test('builder slugs are lowercase words joined by hyphens', () => {
  assert.equal(slugify('Prestige Group & Sons'), 'prestige-group-sons');
  assert.equal(slugify('  ***  '), 'builder');
});

test('the builder hears about the decision, in the same transaction', async () => {
  const { service, calls } = build();
  await service.moderate('p1', { decision: 'approve' }, 'admin-1').catch(() => undefined);
  const live = calls.notices[0] as { tx: unknown; notice: { title: string; link: string; userId: string } };
  assert.equal(live.tx, 'tx');
  assert.equal(live.notice.title, 'Your project is live');
  assert.equal(live.notice.link, '/properties/projects/PRJ-2026-1');
  assert.equal(live.notice.userId, 'u1');

  await service.moderate('p1', { decision: 'request_changes', reviewerFeedback: 'Add the RERA certificate' }, 'admin-1').catch(() => undefined);
  const back = calls.notices[1] as { notice: { title: string; body: string; link: string } };
  assert.equal(back.notice.title, 'Changes needed on your project');
  assert.equal(back.notice.body, 'Add the RERA certificate');
  assert.equal(back.notice.link, '/agent/projects/p1');
});

test('no notice when the project was not in review', async () => {
  const { service, calls } = build({ isMoved: false });
  await assert.rejects(() => service.moderate('p1', { decision: 'approve' }, 'admin-1'), /No project in review/);
  assert.equal(calls.notices.length, 0);
});

test('the builder directory shows the public builder, its live count and cities, and nothing private', async () => {
  const row = {
    builder: {
      id: 'b1',
      slug: 'acme-homes',
      name: 'Acme Homes',
      description: 'Apartments in Hubballi.',
      logoUrl: null,
      establishedYear: 2004,
      website: 'https://acme.example/',
      managedByUserId: 'u-secret',
      isVerified: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    projectCount: 3,
    cities: ['Dharwad', 'Hubballi'],
  };
  const seen: unknown[] = [];
  const repository = {
    async listPublicBuilders(filters: unknown) {
      seen.push(filters);
      return { rows: [row], total: 1 };
    },
  };
  const service = new ProjectsService(repository as never, {} as never, async () => true, {} as never, {} as never);

  const result = await service.listBuilders({ q: 'acme', limit: 24, offset: 0 });

  assert.deepEqual(seen, [{ q: 'acme', limit: 24, offset: 0 }]);
  assert.deepEqual(result, {
    items: [
      {
        id: 'b1',
        slug: 'acme-homes',
        name: 'Acme Homes',
        description: 'Apartments in Hubballi.',
        logoUrl: null,
        establishedYear: 2004,
        website: 'https://acme.example/',
        isVerified: true,
        projectCount: 3,
        cities: ['Dharwad', 'Hubballi'],
      },
    ],
    total: 1,
  });
});

// --- the admin audit log ----------------------------------------------------

const RERA = { reraNumber: 'PRM/KA/RERA/1251/309/PR/221018/005324', reraState: 'Karnataka' };
const CHECKED = { isVerified: true, ...RERA };

test('marking a project RERA-verified, and taking it back, is logged with who and what they checked', async () => {
  const { service, calls } = build({ project: RERA });
  await service.setReraVerified('p1', CHECKED, 'admin-1').catch(() => undefined);

  const verified = build({ project: { ...RERA, reraVerifiedAt: new Date('2026-12-01') } });
  await verified.service.setReraVerified('p1', { isVerified: false }, 'admin-2').catch(() => undefined);

  assert.deepEqual(calls.audits, [
    {
      action: 'project.rera_verified',
      actorUserId: 'admin-1',
      subjectType: 'project',
      subjectId: 'PRJ-2026-1',
      detail: { ...RERA, wasVerified: false },
    },
  ]);
  assert.deepEqual(verified.calls.audits, [
    {
      action: 'project.rera_unverified',
      actorUserId: 'admin-2',
      subjectType: 'project',
      subjectId: 'PRJ-2026-1',
      detail: { ...RERA, wasVerified: true },
    },
  ]);
});

test('a refused RERA mark logs nothing', async () => {
  const noNumber = build();
  await assert.rejects(() => noNumber.service.setReraVerified('p1', CHECKED, 'admin-1'), /no RERA number/);
  const missing = build({ project: null });
  await assert.rejects(() => missing.service.setReraVerified('p1', CHECKED, 'admin-1'), /No such project/);
  const changed = build({ project: RERA, isEditedMeanwhile: true });
  await assert.rejects(() => changed.service.setReraVerified('p1', CHECKED, 'admin-1'), /Reload and check again/);
  const unnamed = build({ project: RERA });
  for (const reraNumber of [undefined, '  ']) {
    await assert.rejects(
      () => unnamed.service.setReraVerified('p1', { isVerified: true, reraNumber, reraState: 'Karnataka' }, 'admin-1'),
      /which RERA number you checked/,
    );
  }
  assert.deepEqual(unnamed.calls.checked, []);
  for (const { calls } of [noNumber, missing, changed, unnamed]) assert.deepEqual(calls.audits, []);
});

test('the number staff checked is compared the way it is stored: upper case, trimmed, blank as none', async () => {
  const { service, calls } = build({ project: RERA });
  const typed = { isVerified: true, reraNumber: ` ${RERA.reraNumber.toLowerCase()} ` };
  await service.setReraVerified('p1', { ...typed, reraState: ' Karnataka ' }, 'admin-1').catch(() => undefined);
  await service.setReraVerified('p1', { ...typed, reraState: ' ' }, 'admin-1').catch(() => undefined);
  await service.setReraVerified('p1', { isVerified: false }, 'admin-1').catch(() => undefined);

  assert.deepEqual(calls.checked, [
    { number: RERA.reraNumber, state: 'Karnataka' },
    { number: RERA.reraNumber, state: null },
    null,
  ]);
});

test('verifying an already verified project says so', async () => {
  const again = build({ project: { ...RERA, reraVerifiedAt: new Date('2026-12-01') } });
  await again.service.setReraVerified('p1', CHECKED, 'admin-1').catch(() => undefined);
  assert.equal((again.calls.audits[0] as { detail: { wasVerified: boolean } }).detail.wasVerified, true);
});

test('marking a builder verified, or not, is logged by its slug', async () => {
  const { service, calls } = build();
  await service.setBuilderVerified('b1', true, 'admin-1');
  await service.setBuilderVerified('b1', false, 'admin-1');
  assert.deepEqual(calls.audits, [
    { action: 'builder.verified', actorUserId: 'admin-1', subjectType: 'builder', subjectId: 'acme-homes', detail: { name: 'Acme Homes' } },
    { action: 'builder.unverified', actorUserId: 'admin-1', subjectType: 'builder', subjectId: 'acme-homes', detail: { name: 'Acme Homes' } },
  ]);

  const unknown = build({ hasBuilder: false });
  await assert.rejects(() => unknown.service.setBuilderVerified('b9', true, 'admin-1'), /No such builder/);
  assert.equal(unknown.calls.audits.length, 0);
});

test('each moderation decision is logged as its own action, with the feedback given', async () => {
  const { service, calls } = build();
  // An approval stores no feedback, so none is logged even if some was sent.
  await service.moderate('p1', { decision: 'approve', reviewerFeedback: 'Looks fine' }, 'admin-1').catch(() => undefined);
  await service.moderate('p1', { decision: 'request_changes', reviewerFeedback: ' Add the RERA certificate ' }, 'admin-1').catch(() => undefined);
  await service.moderate('p1', { decision: 'reject', reviewerFeedback: 'Duplicate of PRJ-2026-7' }, 'admin-2').catch(() => undefined);

  const entry = (action: string, actorUserId: string, reviewerFeedback: string | null) => ({
    action,
    actorUserId,
    subjectType: 'project',
    subjectId: 'PRJ-2026-1',
    detail: { previousStatus: 'draft', reviewerFeedback },
  });
  assert.deepEqual(calls.audits, [
    entry('project.approved', 'admin-1', null),
    entry('project.changes_requested', 'admin-1', 'Add the RERA certificate'),
    entry('project.taken_down', 'admin-2', 'Duplicate of PRJ-2026-7'),
  ]);
});

test('a moderation that changes nothing logs nothing', async () => {
  const notInReview = build({ isMoved: false });
  await assert.rejects(() => notInReview.service.moderate('p1', { decision: 'approve' }, 'admin-1'), /No project in review/);
  const noReason = build();
  await assert.rejects(() => noReason.service.moderate('p1', { decision: 'reject' }, 'admin-1'), /what to change/);
  assert.equal(notInReview.calls.audits.length + noReason.calls.audits.length, 0);
});

const PROJECT_INPUT = { name: 'Sky Gardens', constructionStatus: 'ready' as const, localityPublic: 'Vidyanagar', city: 'Hubballi', state: 'Karnataka' };

test('a project’s text cannot carry a way round the contact reveal', async () => {
  const { service } = build();
  const refused = [
    { name: 'Sky Gardens 98450 12345' },
    { description: 'Mail sales@skygardens.in for a visit' },
    { localityPublic: 'Vidyanagar 9845012345' },
    { amenities: ['Gym', '98450', '12345'] },
    { reraNumber: '9845012345' },
    { reraState: 'Call 9845012345' },
    { name: 'Sky Gardens 98450', localityPublic: '12345' },
  ];
  for (const change of refused)
    await assert.rejects(() => service.update('p1', 'u1', { ...PROJECT_INPUT, ...change }), /Buy ?N ?Build/, JSON.stringify(change));
});

const CONTACT_WEBSITES = [
  'https://wa.me./message/ABCDEF12345',
  'https://x@wa.me/message/ABCDEF12345',
  'https://user:pass@acme.in/',
  'https://WA.LINK/abc123',
  'https://m.me/acmehomes',
  'https://ig.me/m/acmehomes',
  'https://go.bit.ly/abc',
  'https://linktr.ee/acmehomes',
  'https://acme.in/?p=98450%2012345',
  'https://acme.in/98450+12345',
  'https://acme.in/?e=sales@acme.in',
  'https://acme.in/#98450%2012345',
  'https://9845012345.acme.in/',
  'https://acme.in:9845/012345',
  'https://acme.in/?q=%E0%A4%A',
];

const ORDINARY_WEBSITES = [
  'https://www.acmehomes.in/projects/green-park',
  'https://acme.in/2024/11/05/12',
  'https://acme.in:8080/about?tab=2#team',
  'https://acme.in/homes%20for+you',
];

test('an ordinary website is kept, saved and shown', async () => {
  const { service } = build();
  Object.assign(Reflect.get(service, 'repository') as object, {
    findBuilderByManager: async () => BUILDER,
    saveBuilder: async (row: object) => ({ ...BUILDER, ...row }),
  });
  for (const website of ORDINARY_WEBSITES)
    assert.equal((await service.saveMyBuilder('u1', { name: 'Acme Homes', website })).website, website);
});

test('a website saved before the check is not shown', async () => {
  const { service } = build();
  for (const website of [...CONTACT_WEBSITES, 'not a url']) {
    Object.assign(Reflect.get(service, 'repository') as object, {
      findBuilderByManager: async () => ({ ...BUILDER, website }),
    });
    assert.equal((await service.myBuilder('u1'))?.website, null, website);
  }
});

test('the state and RERA state saved before the check are cleaned in what guests read', async () => {
  const { service } = build();
  const project = {
    ...DRAFT,
    name: 'Sky Gardens',
    description: '',
    localityPublic: 'Vidyanagar',
    city: 'Hubballi',
    state: 'Karnataka 9845012345',
    reraState: 'Call 98450 12345',
    amenities: [],
    publishedAt: null,
  };
  Object.assign(Reflect.get(service, 'repository') as object, {
    findPublishedByCode: async () => ({ project, builder: BUILDER, coverUrl: null }),
    listLiveListingCodes: async () => [],
  });
  const shown = await service.publicProject('PRJ-2026-1');
  assert.doesNotMatch(JSON.stringify(shown), /98450/);
  assert.match(shown.state, /^Karnataka /);
});

test('the builder directory cleans each city and drops one that was only a number', async () => {
  const row = { builder: BUILDER, projectCount: 3, cities: ['98450 12345', 'Hubballi', 'Hubballi 9845012345', '(98450 12345)'] };
  const repository = { listPublicBuilders: async () => ({ rows: [row], total: 1 }) };
  const service = new ProjectsService(repository as never, {} as never, async () => true, {} as never, {} as never);
  const { items } = await service.listBuilders({ limit: 24, offset: 0 });
  assert.deepEqual(items[0]?.cities, ['Hubballi', 'Hubballi [contact details removed]']);
});

test('nor can a builder’s name, about text or website', async () => {
  const { service } = build();
  Object.assign(Reflect.get(service, 'repository') as object, { findBuilderByManager: async () => BUILDER });
  for (const change of [
    { name: 'Acme 98450 12345' },
    { description: 'WhatsApp me on 98450 12345' },
    { website: 'https://wa.me/919845012345' },
    { website: 'https://api.whatsapp.com/send?phone=919845012345' },
    { website: 'https://acme.in/call-9845012345' },
    ...CONTACT_WEBSITES.map((website) => ({ website })),
  ])
    await assert.rejects(() => service.saveMyBuilder('u1', { name: 'Acme Homes', ...change }), { statusCode: 400 }, JSON.stringify(change));
});

test('contact details saved before the check are taken out of what guests read', async () => {
  const { service } = build();
  const repository = Reflect.get(service, 'repository') as Record<string, unknown>;
  repository['findBuilderByManager'] = async () => ({ ...BUILDER, description: 'Call 98450 12345', website: 'https://wa.me/919845012345' });
  const builder = await service.myBuilder('u1');
  assert.doesNotMatch(JSON.stringify(builder), /98450/);
});

test('a project picture is kept at the card sizes, served at ?w=, and removed with its copies', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'bnb-project-media-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const storage = new StorageService(root);
  const rows: { storageKey: string; kind: string }[] = [];
  const repository = {
    async findOwn() {
      return DRAFT;
    },
    async addMedia(input: { storageKey: string; kind: string }) {
      rows.push(input);
      return input;
    },
    async removeMedia() {
      return rows[0];
    },
    async findMediaFile(id: string) {
      const row = rows[Number(id.slice(-1))];
      return row ? { ...row, status: 'published', postedByUserId: 'u1' } : null;
    },
    async listSummariesByIds() {
      return [{ project: { ...DRAFT, updatedAt: new Date(), amenities: [], name: '', localityPublic: '', city: '', state: '', description: '' }, builder: BUILDER, bedrooms: [] }];
    },
    async listConfigurations() {
      return [];
    },
    async listMedia() {
      return [];
    },
  };
  const service = new ProjectsService(repository as never, storage, async () => true, undefined, {} as never);
  const jpeg = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: '#789' } }).jpeg().toBuffer();
  await service.addMedia('p1', 'u1', 'photo', jpeg, 'image/jpeg');
  await service.addMedia('p1', 'u1', 'floor_plan', jpeg, 'image/jpeg');

  const app = express().use(createProjectsRouter(service, {} as never));
  const server = app.listen(0);
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;
  const get = async (index: number, query: string) => {
    const response = await fetch(`http://127.0.0.1:${port}/media/00000000-0000-0000-0000-00000000000${index}${query}`);
    assert.equal(response.headers.get('cache-control'), 'public, max-age=86400');
    const meta = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    return `${response.headers.get('content-type')} ${meta.width}`;
  };
  assert.equal(await get(0, ''), 'image/jpeg 2000');
  assert.equal(await get(0, '?w=480'), 'image/webp 480');
  assert.equal(await get(0, '?w=1600'), 'image/webp 1600');
  assert.equal(await get(1, '?w=480'), 'image/webp 1600');

  // A picture from before copies existed.
  rows.push({ storageKey: (await storage.save('projects', jpeg, 'image/jpeg')).key, kind: 'photo' });
  assert.equal(await get(2, '?w=480'), 'image/jpeg 2000');

  await service.removeMedia('p1', 'm0', 'u1');
  assert.equal(await storage.readSized(rows[0]!.storageKey, 480), null);
  assert.equal(await storage.readSized(rows[0]!.storageKey, 1600), null);
});
