import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { randomBytes } from 'node:crypto';
import sharp from 'sharp';

import { openPan } from '../identity/identity-numbers.js';
import { AgentApplicationsRepository } from './agent-applications.repository.js';
import { AgentApplicationsService } from './agent-applications.service.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';

/**
 * Applying to be an agent, through to the agent row that gets paid.
 *
 * Against real migrations: what matters here is what the database keeps —
 * only four Aadhaar digits, one application per account, and an approval that
 * creates exactly one agent with a referral code.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const AADHAAR = '2345 6789 0123';
const PAN = 'ABCDE1234F';
const PDF = Buffer.from('%PDF-1.4');

const track = closeAfterEach();

// PANs are sealed under this; a real deployment sets its own.
process.env.IDENTITY_NUMBER_KEY = randomBytes(32).toString('base64');

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let phone = 9800000200;
  const user = async () =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone, full_name) values ($1, 'Asha Rao') returning id`,
        [`+91${(phone += 1)}`],
      )
    ).rows[0]!.id;

  let stored = 0;
  const saved: Buffer[] = [];
  const storage = {
    async save(_folder: string, bytes: Buffer, contentType: string) {
      saved.push(bytes);
      return { key: `kyc/${++stored}`, contentType, sizeBytes: bytes.length };
    },
    async read() {
      throw new Error('not read in these tests');
    },
    async remove() {},
  };

  let codes = 0;
  const service = new AgentApplicationsService(
    new AgentApplicationsRepository(db as never),
    storage as never,
    undefined,
    () => `BNBTEST${++codes}`,
  );

  return { db, pg, service, user, saved, admin: await user() };
}

const finished = {
  agentType: 'independent_agent',
  details: { fullName: 'Asha Rao', displayName: 'Asha Rao Realty', primaryCity: 'Dharwad' },
  identity: { aadhaarNumber: AADHAAR, panNumber: PAN },
  declarations: { informationAccurate: true, termsAgreed: true },
};

async function readyToSubmit(service: AgentApplicationsService, userId: string) {
  await service.startDraft({ agentType: 'independent_agent' }, userId);
  await service.saveDocument(userId, 'pan', PDF, 'application/pdf', 'pan.pdf');
}

test('a submitted application keeps only the last four Aadhaar digits', async () => {
  const { pg, service, user } = await setup();
  const applicant = await user();
  await readyToSubmit(service, applicant);

  const submitted = await service.submit(finished, applicant);
  assert.equal(submitted.status, 'submitted');
  assert.match(submitted.referenceNumber, /^BNB-AGENT-\d{4}-\d{6}$/);

  const { rows } = await pg.query<{ aadhaar_last4: string; wizard_data: unknown }>(
    `select aadhaar_last4, wizard_data from identity.agent_applications`,
  );
  assert.equal(rows[0]!.aadhaar_last4, '0123');
  assert.doesNotMatch(JSON.stringify(rows[0]!.wizard_data), /2345|6789|ABCDE/);
});

test('the invented numbers the old wizard filled in are refused', async () => {
  const { service, user } = await setup();
  const applicant = await user();
  await readyToSubmit(service, applicant);

  await assert.rejects(
    service.submit({ ...finished, identity: { aadhaarNumber: '•••• •••• 4821', panNumber: PAN } }, applicant),
    { code: 'INVALID_AADHAAR' },
  );
  await assert.rejects(
    service.submit({ ...finished, identity: { aadhaarNumber: AADHAAR, panNumber: 'XXXXX4821X' } }, applicant),
    { code: 'INVALID_PAN' },
  );
});

test('an application cannot be submitted without its PAN scan', async () => {
  const { service, user } = await setup();
  const applicant = await user();
  await service.startDraft({ agentType: 'independent_agent' }, applicant);
  await service.saveDocument(applicant, 'address_proof', PDF, 'application/pdf', 'bill.pdf');

  await assert.rejects(service.submit(finished, applicant), {
    code: 'DOCUMENTS_REQUIRED',
    message: 'Upload your PAN card.',
  });
});

test('an Aadhaar card image is refused and nothing is stored', async () => {
  // Collecting a copy of the card breaks PRD.md:63 and the Aadhaar Act; the
  // last four digits of the number are all the application keeps.
  const { pg, service, user } = await setup();
  const applicant = await user();
  await service.startDraft({ agentType: 'independent_agent' }, applicant);

  await assert.rejects(
    service.saveDocument(applicant, 'aadhaar', PDF, 'application/pdf', 'aadhaar.pdf'),
    { code: 'DOCUMENT_KIND_UNKNOWN' },
  );
  const { rows } = await pg.query(`select id from identity.agent_application_documents`);
  assert.equal(rows.length, 0);
});

test('a draft that already holds an old Aadhaar scan can still be submitted', async () => {
  // Scans sent before this change stay until the purge; they must not trap
  // an applicant whose draft predates it.
  const { pg, service, user } = await setup();
  const applicant = await user();
  await readyToSubmit(service, applicant);
  await pg.query(
    `insert into identity.agent_application_documents
       (application_id, kind, storage_key, content_type, size_bytes, original_name)
     select id, 'aadhaar', 'kyc/old.pdf', 'application/pdf', 8, 'aadhaar.pdf'
       from identity.agent_applications`,
  );

  const submitted = await service.submit(finished, applicant);
  assert.equal(submitted.status, 'submitted');
});

test('the applicant cannot set their own status', async () => {
  const { service, user } = await setup();
  const applicant = await user();
  await readyToSubmit(service, applicant);

  const submitted = await service.submit({ ...finished, status: 'approved' }, applicant);
  assert.equal(submitted.status, 'submitted');
});

test('approval creates one approved agent with a referral code, and approving again keeps it', async () => {
  const { pg, service, user, admin } = await setup();
  const applicant = await user();
  await readyToSubmit(service, applicant);
  await service.submit(finished, applicant);
  const [pending] = await service.listForReview();

  const approved = await service.review({ id: pending!.id, decision: 'approved', feedback: '', adminUserId: admin });
  assert.equal(approved.agentCode, 'BNBTEST1');

  // Approved again after a round trip through "more info": same agent, same code.
  await service.review({ id: pending!.id, decision: 'more_info_required', feedback: 'Clearer PAN scan', adminUserId: admin });
  const again = await service.review({ id: pending!.id, decision: 'approved', feedback: '', adminUserId: admin });
  assert.equal(again.agentCode, 'BNBTEST1');

  const { rows } = await pg.query<{ code: string; agent_name: string; is_approved: boolean }>(
    `select code, agent_name, is_approved from referral.agents`,
  );
  assert.deepEqual(rows, [{ code: 'BNBTEST1', agent_name: 'Asha Rao Realty', is_approved: true }]);
});

test('rejecting or asking for more needs a reason; neither creates an agent', async () => {
  const { pg, service, user, admin } = await setup();
  const applicant = await user();
  await readyToSubmit(service, applicant);
  await service.submit(finished, applicant);
  const [pending] = await service.listForReview();

  await assert.rejects(
    service.review({ id: pending!.id, decision: 'rejected', feedback: '  ', adminUserId: admin }),
    { code: 'FEEDBACK_REQUIRED' },
  );
  await service.review({ id: pending!.id, decision: 'rejected', feedback: 'PAN does not match', adminUserId: admin });

  const { rows } = await pg.query(`select 1 from referral.agents`);
  assert.equal(rows.length, 0);
  assert.equal((await service.mine(applicant))?.reviewerFeedback, 'PAN does not match');
});

test('documents cannot change once an application is approved', async () => {
  const { service, user, admin } = await setup();
  const applicant = await user();
  await readyToSubmit(service, applicant);
  await service.submit(finished, applicant);
  const [pending] = await service.listForReview();
  await service.review({ id: pending!.id, decision: 'approved', feedback: '', adminUserId: admin });

  await assert.rejects(
    service.saveDocument(applicant, 'pan', PDF, 'application/pdf', 'pan.pdf'),
    { code: 'APPLICATION_LOCKED' },
  );
  await assert.rejects(service.startDraft({ agentType: 'agency_owner' }, applicant), {
    code: 'APPLICATION_LOCKED',
  });
});

test('once submitted, the scans and agent type cannot change under the reviewer', async () => {
  const { service, user, admin } = await setup();
  const applicant = await user();
  await readyToSubmit(service, applicant);
  await service.submit(finished, applicant);

  await assert.rejects(
    service.saveDocument(applicant, 'pan', PDF, 'application/pdf', 'other-pan.pdf'),
    { code: 'APPLICATION_LOCKED' },
  );
  const [doc] = await service.myDocuments(applicant);
  await assert.rejects(service.removeDocument(applicant, doc!.id), { code: 'APPLICATION_LOCKED' });
  await assert.rejects(service.startDraft({ agentType: 'agency_owner' }, applicant), {
    code: 'APPLICATION_LOCKED',
  });

  // Asking for more opens it again.
  const [pending] = await service.listForReview();
  await service.review({ id: pending!.id, decision: 'more_info_required', feedback: 'Blurred PAN', adminUserId: admin });
  await service.saveDocument(applicant, 'pan', PDF, 'application/pdf', 'clear-pan.pdf');
});

test('a decision made on a status that has since changed is refused, not applied', async () => {
  const { pg, user, admin } = await setup();
  const applicant = await user();
  const repository = new AgentApplicationsRepository(drizzle(pg) as never);
  const service = new AgentApplicationsService(repository, {
    async save(_f: string, bytes: Buffer, contentType: string) {
      return { key: `kyc/${Math.random()}`, contentType, sizeBytes: bytes.length };
    },
    async read() {
      throw new Error('unused');
    },
    async remove() {},
  } as never);
  await readyToSubmit(service, applicant);
  await service.submit(finished, applicant);
  const [pending] = await service.listForReview();

  // Two admins open it while it is "submitted"; the first rejects.
  await service.review({ id: pending!.id, decision: 'rejected', feedback: 'PAN mismatch', adminUserId: admin });
  const second = await repository.review({
    id: pending!.id,
    status: 'approved',
    expectedStatus: 'submitted',
    reviewerFeedback: null,
    reviewedBy: admin,
    newCode: 'BNBLATE1',
  });

  assert.equal(second, null);
  const { rows } = await pg.query(`select 1 from referral.agents`);
  assert.equal(rows.length, 0);
});

test('the PAN is kept sealed, and reviewers see its last four only', async () => {
  const { db, pg, service, user } = await setup();
  const applicant = await user();
  await readyToSubmit(service, applicant);

  await service.submit(finished, applicant);

  const { rows } = await pg.query<Record<string, unknown>>(`select * from identity.agent_applications`);
  assert.equal(rows[0]!.pan_number, null);
  assert.equal(rows[0]!.pan_last4, '234F');
  assert.ok(!JSON.stringify(rows[0]).includes(PAN));
  assert.equal(openPan(String(rows[0]!.pan_enc), `agent_application:${applicant}`), PAN);

  const [queued] = await new AgentApplicationsRepository(db as never).listForReview();
  assert.equal(queued?.panLast4, '234F');
});

test('an application from before sealing still shows its last four until it is sealed', async () => {
  const { db, pg, user } = await setup();
  const applicant = await user();
  await pg.query(
    `insert into identity.agent_applications (user_id, reference_number, agent_type, status, pan_number, submitted_at)
     values ($1, 'BNB-AGENT-2026-000001', 'independent_agent', 'submitted', 'PQRST9876Z', now())`,
    [applicant],
  );

  const [queued] = await new AgentApplicationsRepository(db as never).listForReview();
  assert.equal(queued?.panLast4, '876Z');
});

test('a verifier cannot decide their own application or mark their own RERA', async () => {
  const { service, user } = await setup();
  const applicant = await user();
  await readyToSubmit(service, applicant);
  await service.submit(finished, applicant);
  const [pending] = await service.listForReview();
  const own = { id: pending!.id, adminUserId: applicant, reviewerStaffRoles: ['verifier' as const] };

  await assert.rejects(service.review({ ...own, decision: 'approved', feedback: '' }), {
    code: 'CANNOT_REVIEW_OWN',
  });
  await assert.rejects(
    service.setReraVerified({ ...own, isVerified: false, reraNumber: '' }),
    { code: 'CANNOT_REVIEW_OWN' },
  );
  assert.equal((await service.listForReview())[0]?.status, 'submitted');

  // An admin is as before.
  const approved = await service.review({ ...own, reviewerStaffRoles: ['head_admin'], decision: 'approved', feedback: '' });
  assert.equal(approved.status, 'approved');
});


test('a photographed PAN card is stored without its hidden data, with the stored size', async () => {
  const { pg, service, user, saved } = await setup();
  const applicant = await user();
  await service.startDraft({ agentType: 'independent_agent' }, applicant);
  const MARK = 'GPS 15.3647N 75.1240E';
  const photo = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#a83' } })
    .withMetadata({ exif: { IFD0: { ImageDescription: MARK } } })
    .jpeg()
    .toBuffer();
  assert.equal(photo.includes(MARK), true);

  await service.saveDocument(applicant, 'pan', photo, 'image/jpeg', 'pan.jpg');

  assert.equal(saved[0]?.includes(MARK), false);
  const { rows } = await pg.query<{ size_bytes: number }>(`select size_bytes from identity.agent_application_documents`);
  assert.equal(Number(rows[0]?.size_bytes), saved[0]?.length);
});
