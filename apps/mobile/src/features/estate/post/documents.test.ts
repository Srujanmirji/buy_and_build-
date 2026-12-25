import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ListingDocument } from '@buybuild/contracts/types';
import { MAX_DOCUMENT_BYTES, documentName, documentProblem, sendDocument, withDocument, type PickedDocument } from './documents.ts';

const doc = (id: string, kind: ListingDocument['kind']): ListingDocument => ({ id, kind, fileName: `${id}.jpg`, uploadedAt: '2026-12-01T00:00:00Z' });
const FILE: PickedDocument = { uri: 'file:///deed.jpg', mimeType: 'image/jpeg', size: 1000, name: 'deed.jpg' };

test('only the API’s types and sizes are accepted', () => {
  assert.equal(documentProblem({ mimeType: 'application/pdf', size: MAX_DOCUMENT_BYTES }), null);
  assert.match(documentProblem({ mimeType: 'image/heic', size: 10 }) ?? '', /JPEG, PNG or WebP/);
  assert.match(documentProblem({ mimeType: 'image/png', size: MAX_DOCUMENT_BYTES + 1 }) ?? '', /over 8MB/);
  assert.equal(documentProblem({ mimeType: 'image/png', size: null }), null);
});

test('the name is the picker’s, cut to 160, or made from the kind', () => {
  assert.equal(documentName({ name: '  deed.jpg ', mimeType: 'image/jpeg' }, 'Proof'), 'deed.jpg');
  assert.equal(documentName({ name: 'a'.repeat(200), mimeType: 'image/jpeg' }, 'Proof').length, 160);
  assert.equal(documentName({ name: '', mimeType: 'image/webp' }, 'Proof of ownership'), 'Proof of ownership.webp');
  // The camera names its photos with a random id, which means nothing to a person.
  assert.equal(
    documentName({ name: 'cc8f05fa-c66c-4a40-ab3b-af6231a42c1c.jpeg', mimeType: 'image/jpeg' }, 'PAN card'),
    'PAN card.jpeg',
  );
});

test('uploading again replaces the same kind and keeps the other', () => {
  const list = withDocument([doc('a', 'ownership_proof'), doc('b', 'agent_authorization')], doc('c', 'ownership_proof'));
  assert.deepEqual(list.map((row) => row.id), ['c', 'b']);
});

test('a refused file is never sent', async () => {
  let sent = 0;
  const result = await sendDocument([], { ...FILE, size: MAX_DOCUMENT_BYTES + 1 }, () => {
    sent += 1;
    return Promise.resolve(doc('x', 'ownership_proof'));
  });
  assert.equal(result.ok, false);
  assert.equal(sent, 0);
});

test('a failed upload keeps the list and says why, including a full quota', async () => {
  const quota = Object.assign(new Error('raw'), { code: 'STORAGE_QUOTA_EXCEEDED' });
  const result = await sendDocument([doc('a', 'ownership_proof')], FILE, () => Promise.reject(quota));
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.message, /storage/);
  const plain = await sendDocument([], FILE, () => Promise.reject(new Error('Offline')));
  assert.deepEqual(plain, { ok: false, message: 'Offline' });
});

test('a saved upload comes back in the list', async () => {
  const result = await sendDocument([], FILE, () => Promise.resolve(doc('n', 'ownership_proof')));
  assert.deepEqual(result.ok && result.documents.map((row) => row.id), ['n']);
});
