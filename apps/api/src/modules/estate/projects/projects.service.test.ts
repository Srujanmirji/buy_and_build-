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

function build(options: { isBuilder?: boolean; project?: Partial<typeof DRAFT> | null } = {}) {
  const calls: { status: unknown[]; configurations: unknown[] } = { status: [], configurations: [] };
  const project = options.project === null ? null : { ...DRAFT, ...options.project };
  const repository = {
    async findOwn() {
      return project;
    },
    async setStatus(id: string, from: unknown, to: unknown, extra: unknown) {
      calls.status.push({ id, from, to, extra });
      return project;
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
  const service = new ProjectsService(repository as never, storage as never, async () => options.isBuilder ?? true);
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
