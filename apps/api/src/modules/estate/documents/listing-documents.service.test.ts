import assert from 'node:assert/strict';
import test from 'node:test';

import { ListingDocumentsService } from './listing-documents.service.js';

function build() {
  const notices: unknown[] = [];
  const audits: unknown[] = [];
  const documents = {
    findCodeAndPoster: async (id: string) => (id === 'missing' ? null : { listingCode: 'PROP-1', postedByUserId: 'poster-1' }),
    tellPoster: async (_userId: string, tell: (executor: object) => Promise<unknown>) => void (await tell({})),
  };
  const service = new ListingDocumentsService(
    documents as never,
    {} as never,
    {} as never,
    { record: async (entry: unknown) => void audits.push(entry) } as never,
    { record: async (_executor: unknown, notice: unknown) => void notices.push(notice) } as never,
  );
  return { service, notices, audits };
}

test('rejecting documents tells the poster why and writes the audit entry', async () => {
  const { service, notices, audits } = build();

  const result = await service.review('listing-1', 'rejected', '  The deed is for another plot.  ', 'admin-7');

  assert.deepEqual(result, { listingCode: 'PROP-1', outcome: 'rejected' });
  assert.deepEqual(notices, [
    {
      userId: 'poster-1',
      kind: 'listing_rejected',
      title: 'Ownership documents not accepted',
      body: 'PROP-1: The deed is for another plot.',
      link: '/sell/listed',
    },
  ]);
  assert.deepEqual(audits, [
    {
      action: 'listing.documents_rejected',
      actorUserId: 'admin-7',
      detail: { listingCode: 'PROP-1', reason: 'The deed is for another plot.' },
      subjectType: 'listing',
      subjectId: 'PROP-1',
    },
  ]);
});

test('asking for more is its own audit action and notice', async () => {
  const { service, notices, audits } = build();

  await service.review('listing-1', 'more_needed', 'Add the latest tax receipt.', 'admin-7');

  assert.equal((notices[0] as { title: string }).title, 'More documents needed');
  assert.equal((audits[0] as { action: string }).action, 'listing.documents_more_needed');
});

test('a review needs a reason and a listing that exists, and records nothing otherwise', async () => {
  const { service, notices, audits } = build();

  await assert.rejects(service.review('listing-1', 'rejected', ' a ', 'admin-7'), { code: 'REASON_REQUIRED' });
  await assert.rejects(service.review('listing-1', 'rejected', 'x'.repeat(301), 'admin-7'), { code: 'REASON_REQUIRED' });
  await assert.rejects(service.review('missing', 'rejected', 'No such listing here', 'admin-7'), { code: 'LISTING_NOT_FOUND' });
  assert.equal(notices.length + audits.length, 0);
});

function fileService(audits: unknown[]) {
  return new ListingDocumentsService(
    {
      findFile: async () => ({
        postedByUserId: 'poster-1',
        storageKey: 'deed-1',
        fileName: 'deed.pdf',
        listingCode: 'PROP-1',
        kind: 'sale_deed',
      }),
    } as never,
    {} as never,
    { read: async () => ({ contentType: 'application/pdf', sizeBytes: 0, stream: {} }) } as never,
    { recordBefore: async (entry: unknown) => void audits.push(entry) } as never,
  );
}

test('a moderator whose account role is buyer can open a private deed, logged first', async () => {
  const audits: unknown[] = [];
  const viewer = { id: 'mod-1', role: 'buyer', staffRoles: ['moderator' as const] };

  const file = await fileService(audits).file('doc-1', viewer);

  assert.equal(file.fileName, 'deed.pdf');
  assert.equal((audits[0] as { action: string }).action, 'listing.document_viewed');
});

test('a deed stays closed to staff without the moderator role', async () => {
  const viewer = { id: 'fin-1', role: 'buyer', staffRoles: ['finance' as const] };

  await assert.rejects(fileService([]).file('doc-1', viewer), { code: 'DOCUMENT_NOT_FOUND' });
});
