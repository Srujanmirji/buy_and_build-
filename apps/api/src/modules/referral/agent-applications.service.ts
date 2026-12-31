import type { StaffRole } from '@buybuild/contracts/types';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { agentApplicationReviewed } from '../notifications/review-messages.js';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../platform/http/app-error.js';
import type { StorageService } from '../../platform/storage/storage.service.js';
import {
  newAgentCode,
  type AgentApplicationsRepository,
  type AgentDecision,
  type AgentRera,
  type NewAgentApplication,
} from './agent-applications.repository.js';
import { panContext, sealPan } from '../identity/identity-numbers.js';
import { refuseOwnReview } from '../identity/refuse-own-review.js';
import { assertCleanText } from '../../platform/content/word-filter.js';
import { stripPaperMetadata } from '../../platform/storage/strip-metadata.js';

type Repository = Pick<
  AgentApplicationsRepository,
  | 'findById'
  | 'findDocument'
  | 'findForUser'
  | 'listApproved'
  | 'listDocuments'
  | 'listForReview'
  | 'removeDocument'
  | 'review'
  | 'saveDocument'
  | 'saveDraft'
  | 'setDesignation'
  | 'setRera'
  | 'setReraVerified'
  | 'submit'
>;

type Storage = Pick<StorageService, 'read' | 'remove' | 'save'>;

type AgentType = NewAgentApplication['agentType'];

const AGENT_TYPES = new Set<string>([
  'independent_agent',
  'agency_owner',
  'agency_team_member',
  'property_consultant',
  'developer_representative',
  'builder_representative',
]);

/**
 * No Aadhaar card image: collecting one breaks PRD.md:63, DECISIONS.md:632
 * and the Aadhaar Act. The application keeps the number's last four digits.
 * Scans sent before this stay readable to reviewers until they are purged.
 */
export const AGENT_DOCUMENT_KINDS = new Map([
  ['pan', 'PAN card'],
  ['address_proof', 'Address proof'],
  // Optional supporting evidence: verifying means staff found the number on the state register.
  ['rera_certificate', 'RERA certificate'],
  // Optional, for builder and developer representatives: staff open it before approving.
  ['authorization_letter', 'Authorization letter'],
]);

/** Needed before anybody can check the PAN number against it. */
const REQUIRED_DOCUMENTS = ['pan'];

/**
 * Nothing changes once it is sent: a submitted application is in the review
 * queue, and swapping a scan after the reviewer has opened it would approve a
 * paid agent on documents nobody checked. It opens again on "more info" or
 * "rejected", and an approval's documents are the record of why.
 */
/** Characters: long enough to be a reason rather than "ok". */
const MIN_DESIGNATION_REASON = 10;

type ApprovedRow = Awaited<ReturnType<AgentApplicationsRepository['listApproved']>>[number];

function approvedAgent(row: ApprovedRow) {
  return {
    ...row,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    bnbVerifiedAt: row.bnbVerifiedAt?.toISOString() ?? null,
    reraVerifiedAt: row.reraVerifiedAt?.toISOString() ?? null,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** As the state registers print them, e.g. PRM/KA/RERA/1251/310/AG/241205/004. The table checks the same. */
const RERA_NUMBER_PATTERN = /^[A-Z0-9/-]{1,60}$/;
const MAX_RERA_STATE = 60;

/**
 * The agent's RERA registration from a request: undefined when the request
 * leaves it out (nothing changes), null when it clears it (an empty number).
 * Optional for agents until C18 says otherwise.
 */
function reraInput(raw: unknown): AgentRera {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new BadRequestError('INVALID_RERA', 'Send your RERA registration number and its state.');
  }
  const { number, state } = raw as Record<string, unknown>;
  // Only an empty number clears it: a missing one is a broken request, not a wish to remove it.
  if (typeof number !== 'string') throw invalidReraNumber();
  const value = number.trim().toUpperCase();
  if (value === '') return null;
  if (!RERA_NUMBER_PATTERN.test(value)) throw invalidReraNumber();

  const place = typeof state === 'string' ? state.trim() : '';
  if (place === '') {
    throw new BadRequestError('RERA_STATE_REQUIRED', 'Choose the state whose RERA register lists your number.');
  }
  // Control characters too: Postgres cannot store NUL, and no state name has a tab.
  if (place.length > MAX_RERA_STATE || /[\u0000-\u001f\u007f]/.test(place)) {
    throw new BadRequestError('INVALID_RERA_STATE', `Enter the state in up to ${MAX_RERA_STATE} characters.`);
  }
  return { number: value, state: place };
}

function invalidReraNumber() {
  return new BadRequestError(
    'INVALID_RERA_NUMBER',
    'Enter your RERA registration number as on the certificate: letters, digits, / and - only, up to 60 characters.',
  );
}

const LOCKED_STATUSES = new Set(['submitted', 'identity_review', 'professional_review', 'approved']);

const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

/** Matches the seller and listing codes: BNB-AGENT-2026-123456. */
export function newAgentReference(now = new Date()): string {
  return `BNB-AGENT-${now.getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
}

function text(raw: unknown, max: number): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().slice(0, max);
  return value === '' ? null : value;
}

function asRecord(raw: unknown): Record<string, unknown> {
  return raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

function toAgentType(raw: unknown): AgentType {
  if (typeof raw !== 'string' || !AGENT_TYPES.has(raw)) {
    throw new BadRequestError('INVALID_AGENT_TYPE', 'Choose which kind of agent you are.');
  }
  return raw as AgentType;
}

/**
 * The full twelve digits, from which only the last four are kept.
 *
 * Asking for all twelve rather than four is what makes the field a check: a
 * masked or invented number — the wizard used to fill in `•••• •••• 4821` for
 * everybody — has fewer than twelve digits and is refused.
 */
function aadhaarLast4(raw: unknown): string {
  const digits = typeof raw === 'string' ? raw.replace(/[\s-]/g, '') : '';
  if (!/^[2-9][0-9]{11}$/.test(digits)) {
    throw new BadRequestError('INVALID_AADHAAR', 'Enter your 12-digit Aadhaar number.');
  }
  return digits.slice(-4);
}

/** A masked PAN passes the pattern — X is a letter — so all-X is refused too. */
function panNumber(raw: unknown): string {
  const pan = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (!PAN_PATTERN.test(pan) || pan.startsWith('XXXXX')) {
    throw new BadRequestError('INVALID_PAN', 'Enter your 10-character PAN, like ABCDE1234F.');
  }
  return pan;
}

function toStatus(row: {
  referenceNumber: string;
  status: string;
  agentType: string;
  primaryCity: string | null;
  submittedAt: Date | null;
  reviewerFeedback: string | null;
  reraNumber: string | null;
  reraState: string | null;
  reraVerifiedAt: Date | null;
}) {
  return {
    referenceNumber: row.referenceNumber,
    status: row.status,
    agentType: row.agentType,
    primaryCity: row.primaryCity,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    reviewerFeedback: row.reviewerFeedback,
    reraNumber: row.reraNumber,
    reraState: row.reraState,
    reraVerifiedAt: row.reraVerifiedAt?.toISOString() ?? null,
  };
}

export class AgentApplicationsService {
  constructor(
    private readonly repository: Repository,
    private readonly storage: Storage,
    /** Optional so tests can construct the service without notifications. */
    private readonly notifications?: Pick<NotificationsService, 'record'>,
    private readonly makeCode: () => string = newAgentCode,
  ) {}

  async mine(userId: string) {
    const row = await this.repository.findForUser(userId);
    return row === null ? null : toStatus(row);
  }

  private async ownApplication(userId: string) {
    const application = await this.repository.findForUser(userId);
    if (application === null) {
      throw new NotFoundError(
        'APPLICATION_NOT_FOUND',
        'Choose your agent type before adding documents.',
      );
    }
    return application;
  }

  private static assertEditable(status: string) {
    if (LOCKED_STATUSES.has(status)) {
      throw new ConflictError(
        'APPLICATION_LOCKED',
        status === 'approved'
          ? 'This application is already approved.'
          : 'Somebody is reviewing this application. It cannot be changed until they are done.',
      );
    }
  }

  /**
   * Opens an application — the first step of the wizard — so documents have
   * something to belong to. Never moves a submitted one back to draft.
   */
  async startDraft(body: unknown, userId: string) {
    const agentType = toAgentType(asRecord(body).agentType);
    const rera = reraInput(asRecord(body).rera);
    const existing = await this.repository.findForUser(userId);
    if (existing !== null) AgentApplicationsService.assertEditable(existing.status);

    const row = await this.repository.saveDraft({
      userId,
      agentType,
      referenceNumber: existing?.referenceNumber ?? newAgentReference(),
      rera,
    });
    return toStatus(row);
  }

  /**
   * Takes a finished application. The status is set here, never read from the
   * request: an applicant who could send `status: "approved"` would approve
   * themselves.
   */
  async submit(body: unknown, userId: string) {
    const source = asRecord(body);
    const details = asRecord(source.details);
    const identity = asRecord(source.identity);
    const declarations = asRecord(source.declarations);

    const existing = await this.ownApplication(userId);
    AgentApplicationsService.assertEditable(existing.status);
    const rera = reraInput(source.rera);

    const fullName = text(details.fullName, 120);
    if (fullName === null) {
      throw new BadRequestError('NAME_REQUIRED', 'Enter your full name as on your PAN card.');
    }
    const primaryCity = text(details.primaryCity, 80);
    if (primaryCity === null) {
      throw new BadRequestError('CITY_REQUIRED', 'Enter the city you work in.');
    }
    assertCleanText({
      fullName,
      displayName: text(details.displayName, 80),
      agencyName: text(details.agencyName, 120),
      city: primaryCity,
    });
    if (declarations.informationAccurate !== true || declarations.termsAgreed !== true) {
      throw new BadRequestError(
        'DECLARATIONS_REQUIRED',
        'Confirm your details are accurate and accept the agent terms.',
      );
    }

    const uploaded = new Set((await this.repository.listDocuments(existing.id)).map((d) => d.kind));
    const missing = REQUIRED_DOCUMENTS.filter((kind) => !uploaded.has(kind));
    if (missing.length > 0) {
      throw new BadRequestError(
        'DOCUMENTS_REQUIRED',
        `Upload your ${missing.map((kind) => AGENT_DOCUMENT_KINDS.get(kind)).join(' and ')}.`,
      );
    }

    const years = Number(details.yearsOfExperience);
    const application: NewAgentApplication = {
      userId,
      referenceNumber: existing.referenceNumber,
      agentType: toAgentType(source.agentType ?? existing.agentType),
      aadhaarLast4: aadhaarLast4(identity.aadhaarNumber),
      // Sealed: the plain column is never written (identity-numbers.ts).
      panNumber: null,
      ...sealPan(panNumber(identity.panNumber), panContext.agentApplication(userId)),
      primaryCity,
      // Named fields only. Spreading the body is how a full Aadhaar number
      // would end up in a jsonb column after all the care taken above.
      wizardData: {
        details: {
          fullName,
          displayName: text(details.displayName, 80) ?? fullName,
          agencyName: text(details.agencyName, 120),
          yearsOfExperience: Number.isInteger(years) && years >= 0 && years <= 60 ? years : null,
        },
        professional: { publicDisplayName: text(details.displayName, 80) ?? fullName },
        declarations: { informationAccurate: true, termsAgreed: true },
      },
      submittedAt: new Date(),
    };

    return toStatus(await this.repository.submit({ ...application, rera }));
  }

  /**
   * An approved agent adds or changes their RERA registration. Before
   * approval it goes with the draft or the submission instead, which are
   * locked once approved.
   */
  async setMyRera(body: unknown, userId: string) {
    const rera = reraInput(asRecord(body));

    await this.ownApplication(userId);
    // The status is checked in the update itself, so it is the status at that moment.
    const row = await this.repository.setRera(userId, rera);
    if (row === null) {
      throw new ConflictError('NOT_APPROVED', 'Add your RERA number to your application; this is for approved agents.');
    }
    return toStatus(row);
  }

  /**
   * Staff found the number on the state RERA register, or take that back.
   * Verifying names the number they checked, so one the agent changed while
   * they looked is refused rather than verified unseen.
   */
  async setReraVerified(input: {
    id: string;
    isVerified: unknown;
    reraNumber: unknown;
    reraState?: unknown;
    adminUserId: string;
    reviewerStaffRoles?: readonly StaffRole[];
  }) {
    if (typeof input.isVerified !== 'boolean') {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'isVerified must be true or false.');
    }
    const checked = typeof input.reraNumber === 'string' ? input.reraNumber.trim().toUpperCase() : '';
    // Optional, for an older client; when sent, the state must still be the one checked.
    const checkedState = typeof input.reraState === 'string' ? input.reraState.trim() : null;
    if (input.isVerified && checked === '') {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Say which RERA number you checked on the register.');
    }
    const existing = UUID.test(input.id) ? await this.repository.findById(input.id) : null;
    if (existing === null) throw new NotFoundError('APPLICATION_NOT_FOUND', 'No such application.');
    refuseOwnReview(existing.userId, input.adminUserId, input.reviewerStaffRoles);

    const row = await this.repository.setReraVerified({
      id: input.id,
      isVerified: input.isVerified,
      checkedNumber: input.isVerified ? checked : null,
      checkedState: input.isVerified ? checkedState : null,
      adminUserId: input.adminUserId,
    });
    if (row === null) {
      if (existing.reraNumber === null) {
        throw new ConflictError('RERA_NUMBER_MISSING', 'This agent has not given a RERA number to check.');
      }
      throw new ConflictError(
        'RERA_NUMBER_CHANGED',
        'The agent changed their RERA number or state since you opened it. Reload and check again.',
      );
    }
    return {
      referenceNumber: row.referenceNumber,
      rera: {
        reraNumber: row.reraNumber,
        reraState: row.reraState,
        reraVerifiedAt: row.reraVerifiedAt?.toISOString() ?? null,
      },
    };
  }

  async myDocuments(userId: string) {
    const application = await this.ownApplication(userId);
    return this.repository.listDocuments(application.id);
  }

  /** Bytes to storage first, row second — see SellerService.saveDocument. */
  async saveDocument(
    userId: string,
    kind: string,
    bytes: Buffer,
    contentType: string,
    originalName: string,
  ) {
    if (!AGENT_DOCUMENT_KINDS.has(kind)) {
      throw new BadRequestError('DOCUMENT_KIND_UNKNOWN', `"${kind}" is not a document this form asks for.`);
    }

    const application = await this.ownApplication(userId);
    AgentApplicationsService.assertEditable(application.status);

    const stored = await this.storage.save('kyc', stripPaperMetadata(bytes, contentType), contentType);
    let saved: Awaited<ReturnType<AgentApplicationsRepository['saveDocument']>>;
    try {
      saved = await this.repository.saveDocument({
        userId,
        applicationId: application.id,
        kind,
        storageKey: stored.key,
        contentType: stored.contentType,
        sizeBytes: stored.sizeBytes,
        originalName: originalName.replace(/[/\\]/g, '').trim().slice(0, 120) || 'document',
      });
    } catch (error) {
      // No row points at this scan, so nothing would ever remove it later.
      await this.storage.remove(stored.key);
      throw error;
    }
    const { document, replacedKey } = saved;

    if (replacedKey !== null) await this.storage.remove(replacedKey);
    return document;
  }

  async removeDocument(userId: string, documentId: string) {
    const application = await this.ownApplication(userId);
    const document = await this.repository.findDocument(documentId);

    // The same answer either way, so a stranger learns nothing about the id.
    if (document === null || document.applicationId !== application.id) {
      throw new NotFoundError('DOCUMENT_NOT_FOUND', 'That document is not here.');
    }
    AgentApplicationsService.assertEditable(application.status);

    const key = await this.repository.removeDocument(documentId);
    if (key !== null) await this.storage.remove(key);
  }

  async listApproved() {
    return (await this.repository.listApproved()).map(approvedAgent);
  }

  /**
   * Staff grant or revoke the Buy N Build Verified Agent designation. A written
   * reason is required either way; it goes to the audit log, and a grant's
   * reason is kept with the designation.
   */
  async setDesignation(input: { id: string; grant: unknown; reason: unknown; adminUserId: string }) {
    if (typeof input.grant !== 'boolean') {
      throw new BadRequestError('INVALID_DESIGNATION', 'Say whether to grant or revoke the designation.');
    }
    const reason = typeof input.reason === 'string' ? input.reason.trim().slice(0, 500) : '';
    if (reason.length < MIN_DESIGNATION_REASON) {
      throw new BadRequestError('REASON_REQUIRED', 'Write a sentence on why, so a colleague can check it later.');
    }

    const changed = await this.repository.setDesignation({
      id: input.id,
      grant: input.grant,
      reason,
      adminUserId: input.adminUserId,
    });
    if (!changed) {
      if ((await this.repository.findById(input.id)) === null) {
        throw new NotFoundError('APPLICATION_NOT_FOUND', 'No such application.');
      }
      throw new BadRequestError('NOT_APPROVED', 'Only an approved agent can have the “Checked by Buy N Build” badge.');
    }

    const [agent] = await this.repository.listApproved(1, input.id);
    return { agent: approvedAgent(agent), reason };
  }

  async listForReview() {
    const rows = await this.repository.listForReview();
    return rows.map((row) => ({
      ...row,
      submittedAt: row.submittedAt?.toISOString() ?? null,
      reraVerifiedAt: row.reraVerifiedAt?.toISOString() ?? null,
    }));
  }

  async documentsForReview(applicationId: string) {
    return this.repository.listDocuments(applicationId);
  }

  /** Admin only — the route that returns an Aadhaar card is behind the guard. */
  async readDocumentForReview(documentId: string) {
    const document = await this.repository.findDocument(documentId);
    if (document === null) {
      throw new NotFoundError('DOCUMENT_NOT_FOUND', 'That document is not here.');
    }
    const file = await this.storage.read(document.storageKey);
    return { ...file, originalName: document.originalName, kind: document.kind };
  }

  /**
   * An admin's decision. A reason is required to reject or to ask for more —
   * a status alone gives the applicant nothing to act on. Approval creates the
   * agent, with a referral code, in the same transaction.
   */
  async review(input: {
    id: string;
    decision: unknown;
    feedback: unknown;
    adminUserId: string;
    reviewerStaffRoles?: readonly StaffRole[];
  }) {
    const decision = String(input.decision);
    if (!['approved', 'rejected', 'more_info_required'].includes(decision)) {
      throw new BadRequestError('INVALID_DECISION', 'Approve, reject, or ask for more information.');
    }

    const feedback = typeof input.feedback === 'string' ? input.feedback.trim().slice(0, 1000) : '';
    if (decision !== 'approved' && feedback === '') {
      throw new BadRequestError('FEEDBACK_REQUIRED', 'Say what is wrong, so the applicant can fix it.');
    }

    const existing = await this.repository.findById(input.id);
    if (existing === null) {
      throw new NotFoundError('APPLICATION_NOT_FOUND', 'No such application.');
    }
    refuseOwnReview(existing.userId, input.adminUserId, input.reviewerStaffRoles);
    if (existing.status === 'draft') {
      throw new ConflictError('NOT_SUBMITTED', 'That application has not been submitted yet.');
    }

    const status = decision as AgentDecision;
    const notifications = this.notifications;
    const saved = await this.repository.review(
      {
        id: input.id,
        status,
        expectedStatus: existing.status,
        reviewerFeedback: feedback === '' ? null : feedback,
        reviewedBy: input.adminUserId,
        newCode: this.makeCode(),
      },
      notifications &&
        (async (tx, reviewed) => {
          await notifications.record(tx, agentApplicationReviewed(status, reviewed));
        }),
    );

    // It existed a moment ago, so no row means another decision landed first.
    // Refusing beats silently replacing that reviewer's decision and feedback.
    if (saved === null) {
      throw new ConflictError(
        'ALREADY_DECIDED',
        'Somebody else decided on this application just now. Reload to see their decision.',
      );
    }

    return {
      id: saved.id,
      referenceNumber: saved.referenceNumber,
      status: saved.status,
      reviewerFeedback: saved.reviewerFeedback,
      agentCode: saved.agentCode,
    };
  }
}
