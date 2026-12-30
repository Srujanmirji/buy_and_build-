import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildWork,
  hasWorkChanges,
  photoProblem,
  sendWork,
  workKinds,
  type WorkDraft,
} from './jobForm.ts';

const draft = (over: Partial<WorkDraft> = {}): WorkDraft => ({
  title: 'House with a fitted kitchen',
  category: 'Contractor',
  city: 'Hubballi',
  year: '2026',
  description: 'We built a two-bedroom house.',
  ...over,
});

test('a filled form is sent trimmed, with the year as a number and no image link', () => {
  const built = buildWork(draft({ title: '  Compound wall  ' }), true);
  assert.ok(built.ok);
  assert.deepEqual(built.request, {
    title: 'Compound wall',
    category: 'Contractor',
    city: 'Hubballi',
    year: 2026,
    description: 'We built a two-bedroom house.',
    imageUrl: '',
  });
});

test('each missing or short answer says what to fix, by the server limits', () => {
  const error = (over: Partial<WorkDraft>) => {
    const built = buildWork(draft(over), true);
    return built.ok ? '' : built.error;
  };
  assert.match(error({ title: 'ab' }), /name of the job/);
  assert.match(error({ category: '' }), /kind of work/);
  assert.match(error({ city: 'H' }), /city/);
  assert.match(error({ year: '1899' }), /year/);
  assert.match(error({ year: '2101' }), /year/);
  assert.match(error({ year: '' }), /year/);
  assert.match(error({ description: 'Too short' }), /10 characters/);
});

test('a job cannot be added without its photo: there is no way to give it one later', () => {
  const built = buildWork(draft(), false);
  assert.equal(built.ok ? '' : built.error, 'Choose a photo of the job.');
});

test('the kinds of work are the trade and the other services, each once', () => {
  assert.deepEqual(workKinds({ category: 'plumbers', alsoCategories: ['plumbers'] }), ['Plumber']);
});

test('only a JPEG, PNG or WebP up to 8 MB may go up', () => {
  assert.equal(photoProblem({ mimeType: 'image/jpeg', size: null }), null);
  assert.notEqual(photoProblem({ mimeType: 'application/pdf', size: 10 }), null);
  assert.notEqual(photoProblem({ mimeType: 'image/png', size: 8 * 1024 * 1024 + 1 }), null);
});

const photo = { uri: 'file:///a.jpg', mimeType: 'image/jpeg', size: 10, name: 'a.jpg' };
const request = {
  title: 'Wall',
  category: 'Contractor',
  city: 'Hubballi',
  year: 2026,
  description: 'A long wall.',
  imageUrl: '',
};

test('a photo that fails after the job was added is sent again without adding the job twice', async () => {
  let added = 0;
  let uploads = 0;
  const send = (createdId: string | null) =>
    sendWork({
      createdId,
      request,
      photo,
      add: async () => ({ id: `job-${++added}` }),
      upload: async () => {
        if (++uploads === 1) throw new Error('No signal.');
      },
    });
  const first = await send(null);
  assert.deepEqual(first, { ok: false, createdId: 'job-1', message: 'No signal.' });
  const second = await send(first.ok ? null : first.createdId);
  assert.deepEqual(second, { ok: true });
  assert.equal(added, 1);
});

test('a job the server refuses leaves nothing to retry but the whole thing', async () => {
  const result = await sendWork({
    createdId: null,
    request,
    photo: null,
    add: async () => {
      throw new Error('Some words are not allowed.');
    },
    upload: async () => assert.fail('nothing to upload'),
  });
  assert.deepEqual(result, { ok: false, createdId: null, message: 'Some words are not allowed.' });
});

test('a job form is changed once something is typed or a photo is chosen', () => {
  const opened = { title: '', category: '', city: 'Hubballi', year: '2026', description: '' };
  assert.equal(hasWorkChanges({ ...opened }, opened, false), false);
  assert.equal(hasWorkChanges({ ...opened, title: 'Kitchen' }, opened, false), true);
  assert.equal(hasWorkChanges(opened, opened, true), true);
});

test('a refused job names the field to put the message under', () => {
  const named = (built: ReturnType<typeof buildWork>) => (built.ok ? null : built.field);
  assert.equal(named(buildWork(draft({ title: 'a' }), true)), 'title');
  assert.equal(named(buildWork(draft({ year: '26' }), true)), 'year');
  assert.equal(named(buildWork(draft(), false)), 'photo');
});
