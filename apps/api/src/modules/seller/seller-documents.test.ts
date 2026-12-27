import assert from 'node:assert/strict';
import test from 'node:test';

import sharp from 'sharp';

import { SellerService } from './seller.service.js';

const PDF = Buffer.from('%PDF-1.4');

/**
 * The document half of the seller application, over fakes that remember.
 *
 * The storage fake records what it was asked to write and delete, because the
 * failures worth guarding here are about which bytes survive a replacement —
 * not about whether a call happened.
 */
function build(status = 'draft', application: { id: string; status: string } | null = null) {
  const app = application ?? { id: 'app-1', userId: 'user-1', status };
  const rows = new Map<string, Record<string, unknown>>();
  const files = new Map<string, Buffer>();
  const removed: string[] = [];
  let counter = 0;

  const repository = {
    async findForUser() {
      return app;
    },
    async listDocuments(applicationId: string) {
      return [...rows.values()].filter((r) => r.applicationId === applicationId);
    },
    async saveDocument(input: Record<string, unknown>) {
      const existing = [...rows.values()].find(
        (r) => r.applicationId === input.applicationId && r.kind === input.kind,
      );
      const replacedKey = (existing?.storageKey as string | undefined) ?? null;
      if (existing) rows.delete(existing.id as string);

      const id = `doc-${++counter}`;
      const row = { ...input, id };
      rows.set(id, row);
      return { document: row, replacedKey };
    },
    async findDocument(id: string) {
      const row = rows.get(id);
      return row ? { ...row, ownerId: 'user-1' } : null;
    },
    async removeDocument(id: string) {
      const row = rows.get(id);
      rows.delete(id);
      return (row?.storageKey as string | undefined) ?? null;
    },
  };

  const storage = {
    async save(folder: string, bytes: Buffer, contentType: string) {
      const key = `${folder}/file-${files.size + 1}`;
      files.set(key, bytes);
      return { key, contentType, sizeBytes: bytes.length };
    },
    async read(key: string) {
      return { stream: files.get(key) as never, contentType: 'application/pdf', sizeBytes: 8 };
    },
    async remove(key: string) {
      removed.push(key);
      files.delete(key);
    },
  };

  return {
    service: new SellerService(repository as never, storage as never),
    rows,
    files,
    removed: () => removed,
  };
}

test('an uploaded document is stored and recorded against the application', async () => {
  const { service, files, rows } = build();

  const saved = await service.saveDocument('user-1', 'pan', PDF, 'application/pdf', 'pan.pdf');

  // Read back from what was stored: the response deliberately does not carry
  // the application id, so asserting it there tested the fake, not the code.
  assert.equal(saved.kind, 'pan');
  assert.equal(rows.get(saved.id)?.applicationId, 'app-1');
  assert.equal(files.size, 1);
});

test('re-uploading the same kind replaces it and deletes the old file', async () => {
  // Without the delete, every correction leaves an Aadhaar card on disk that
  // nothing points at and nobody will ever find to remove.
  const { service, rows, removed, files } = build();

  await service.saveDocument('user-1', 'pan', PDF, 'application/pdf', 'first.pdf');
  await service.saveDocument('user-1', 'pan', PDF, 'application/pdf', 'second.pdf');

  assert.equal(rows.size, 1, 'one PAN card, not two');
  assert.equal(removed().length, 1, 'the replaced file was deleted');
  assert.equal(files.size, 1);
});

test('a kind the form never asks for is refused', async () => {
  // Otherwise the database CHECK rejects it and a typo surfaces as a 500.
  const { service } = build();

  await assert.rejects(
    () => service.saveDocument('user-1', 'passport', PDF, 'application/pdf', 'p.pdf'),
    /not a document this form asks for/i,
  );
});

test('documents cannot be changed while a reviewer has the application open', async () => {
  // Swapping the Aadhaar out mid-review records a decision against evidence
  // that is no longer there.
  for (const status of ['identity_review', 'professional_review']) {
    const { service } = build(status);

    await assert.rejects(
      () => service.saveDocument('user-1', 'pan', PDF, 'application/pdf', 'x.pdf'),
      /reviewing this application/i,
      status,
    );
  }
});

test('an approved application keeps the documents it was approved on', async () => {
  const { service } = build('approved');

  await assert.rejects(
    () => service.saveDocument('user-1', 'pan', PDF, 'application/pdf', 'x.pdf'),
    /approved/i,
  );
});

test('a rejected applicant can replace the document that was wrong', async () => {
  // The whole point of a rejection is that it can be fixed.
  const { service } = build('rejected');

  const saved = await service.saveDocument('user-1', 'pan', PDF, 'application/pdf', 'fixed.pdf');

  assert.equal(saved.kind, 'pan');
});

test('a path in the filename does not survive into the record', async () => {
  // It is only ever printed for a reviewer, but it is the one field here the
  // applicant writes.
  const { service } = build();

  const saved = await service.saveDocument(
    'user-1',
    'pan',
    PDF,
    'application/pdf',
    '../../etc/passwd',
  );

  assert.equal(saved.originalName, '....etcpasswd');
});

test('an empty filename still records something a reviewer can read', async () => {
  const { service } = build();

  const saved = await service.saveDocument('user-1', 'pan', PDF, 'application/pdf', '   ');

  assert.equal(saved.originalName, 'document');
});

test('deleting removes the row and the bytes together', async () => {
  const { service, rows, removed } = build();
  const saved = await service.saveDocument('user-1', 'pan', PDF, 'application/pdf', 'pan.pdf');

  await service.removeDocument('user-1', saved.id as string);

  assert.equal(rows.size, 0);
  assert.equal(removed().length, 1);
});

test("somebody else's document cannot be deleted, and is not confirmed to exist", async () => {
  // Same message as "not found": telling a stranger "that exists but is not
  // yours" confirms a document id belongs to somebody.
  const { service } = build();
  await service.saveDocument('user-1', 'pan', PDF, 'application/pdf', 'pan.pdf');

  const other = build('draft', { id: 'app-2', status: 'draft' });

  await assert.rejects(
    () => other.service.removeDocument('user-2', 'doc-1'),
    /not here/i,
  );
});

test('an Aadhaar card image is refused and nothing is stored', async () => {
  // Collecting a copy of the card breaks PRD.md:63 and the Aadhaar Act.
  const { service, files } = build();

  await assert.rejects(
    service.saveDocument('user-1', 'aadhaar', PDF, 'application/pdf', 'aadhaar.pdf'),
    { code: 'DOCUMENT_KIND_UNKNOWN' },
  );
  assert.equal(files.size, 0);
});

const MARK = 'GPS 15.3647N 75.1240E';
/** A small photo carrying a stand-in for where it was taken. */
const markedPhoto = () =>
  sharp({ create: { width: 8, height: 8, channels: 3, background: '#a83' } })
    .withMetadata({ exif: { IFD0: { ImageDescription: MARK } } })
    .jpeg()
    .toBuffer();

test('a photographed document is stored without its hidden data, with the stored size', async () => {
  const { service, files, rows } = build();
  const photo = await markedPhoto();
  assert.equal(photo.includes(MARK), true);

  const saved = await service.saveDocument('user-1', 'pan', photo, 'image/jpeg', 'pan.jpg');

  const [stored] = [...files.values()];
  assert.equal(stored?.includes(MARK), false);
  assert.equal(rows.get(saved.id)?.sizeBytes, stored?.length);
});

test('a picture that cannot be read is still accepted, as sent', async () => {
  const { service, files } = build();
  const odd = Buffer.from('not really a picture');

  await service.saveDocument('user-1', 'pan', odd, 'image/jpeg', 'pan.jpg');

  assert.deepEqual([...files.values()], [odd]);
});
