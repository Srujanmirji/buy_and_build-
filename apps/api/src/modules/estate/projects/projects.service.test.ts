import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ProjectsService, slugify, submitProblem } from './projects.service.js';

const DRAFT = {
  id: 'p1',
  status: 'draft' as const,
  constructionStatus: 'under_construction' as const,
  reraNumber: null as string | null,
  reraState: null as string | null,
  postedByUserId: 'u1',
};

function build(options: { isBuilder?: boolean; project?: Partial<typeof DRAFT> | null; isMoved?: boolean } = {}) {
  const calls: { status: unknown[]; configurations: unknown[]; notices: unknown[] } = {
    status: [],
    configurations: [],
    notices: [],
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
      return row;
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
  const service = new ProjectsService(
    repository as never,
    storage as never,
    async () => options.isBuilder ?? true,
    notifications as never,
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
  await assert.rejects(() => service.moderate('p1', { decision: 'request_changes' }), /what to change/);
  await assert.rejects(() => service.moderate('p1', { decision: 'reject', reviewerFeedback: '  ' }), /what to change/);
  assert.equal(calls.status.length, 0);
});

test('approving publishes from review only', async () => {
  const { service, calls } = build();
  await service.moderate('p1', { decision: 'approve' }).catch(() => undefined);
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
  await assert.rejects(() => service.mediaFile('m1', 'someone-else'), /Not found/);
  assert.equal((await service.mediaFile('m1', 'u1')).contentType, 'image/jpeg');
});

test('builder slugs are lowercase words joined by hyphens', () => {
  assert.equal(slugify('Prestige Group & Sons'), 'prestige-group-sons');
  assert.equal(slugify('  ***  '), 'builder');
});

test('the builder hears about the decision, in the same transaction', async () => {
  const { service, calls } = build();
  await service.moderate('p1', { decision: 'approve' }).catch(() => undefined);
  const live = calls.notices[0] as { tx: unknown; notice: { title: string; link: string; userId: string } };
  assert.equal(live.tx, 'tx');
  assert.equal(live.notice.title, 'Your project is live');
  assert.equal(live.notice.link, '/properties/projects/PRJ-2026-1');
  assert.equal(live.notice.userId, 'u1');

  await service.moderate('p1', { decision: 'request_changes', reviewerFeedback: 'Add the RERA certificate' }).catch(() => undefined);
  const back = calls.notices[1] as { notice: { title: string; body: string; link: string } };
  assert.equal(back.notice.title, 'Changes needed on your project');
  assert.equal(back.notice.body, 'Add the RERA certificate');
  assert.equal(back.notice.link, '/agent/projects/p1');
});

test('no notice when the project was not in review', async () => {
  const { service, calls } = build({ isMoved: false });
  await assert.rejects(() => service.moderate('p1', { decision: 'approve' }), /No project in review/);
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
  const service = new ProjectsService(repository as never, {} as never, async () => true, {} as never);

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
