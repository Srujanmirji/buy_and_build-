import { BadRequestError, ConflictError, NotFoundError } from '../../src/http/app-error.js';
import type { NewSellerApplication, SellerRepository } from './seller.repository.js';

type Repository = Pick<
  SellerRepository,
  'findById' | 'findForUser' | 'listForReview' | 'review' | 'submit'
>;

const SELLER_TYPES = new Set(['materials', 'properties', 'services']);

/** Digits only, so "•••• •••• 8890" and "1234-5678" both give "8890". */
function lastFourDigits(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;

  const digits = raw.replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : null;
}

function trimmedOrNull(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;

  const value = raw.trim();
  return value === '' ? null : value;
}

/**
 * Everything the wizard collects that is not one of the named columns.
 *
 * Whitelisted rather than spread. Spreading the request body into storage is a
 * mistake this codebase has made three times — it is how `role`, `isVerified`
 * and a phone number all became things a client could set. Here it would also
 * be how a full Aadhaar number ends up in a jsonb column after all the care
 * taken to keep only its last four.
 */
const WIZARD_SECTIONS = ['selling', 'business', 'declarations'] as const;

const FORBIDDEN_KEYS = /aadhaar|pan|account|ifsc|cheque|password|otp|token/i;

function pickWizardData(source: Record<string, unknown>): Record<string, unknown> {
  const picked: Record<string, unknown> = {};

  for (const section of WIZARD_SECTIONS) {
    const value = source[section];
    if (value === undefined || value === null || typeof value !== 'object') continue;

    const clean: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      // Documents are not stored at all — there is nowhere to put a file — and
      // anything that reads like an identity or bank number is dropped here so
      // it cannot arrive by a route the named columns are guarding.
      if (key === 'documents' || FORBIDDEN_KEYS.test(key)) continue;
      clean[key] = entry;
    }

    picked[section] = clean;
  }

  return picked;
}

export class SellerService {
  constructor(private readonly repository: Repository) {}

  async mine(userId: string) {
    const row = await this.repository.findForUser(userId);
    if (row === null) return null;

    return {
      referenceNumber: row.referenceNumber,
      status: row.status,
      sellerTypes: row.sellerTypes,
      businessName: row.businessName,
      submittedAt: row.submittedAt?.toISOString() ?? null,
      reviewerFeedback: row.reviewerFeedback,
    };
  }

  async listForReview() {
    const rows = await this.repository.listForReview();

    return rows.map((row) => ({
      id: row.id,
      referenceNumber: row.referenceNumber,
      status: row.status,
      sellerTypes: row.sellerTypes,
      businessName: row.businessName,
      businessType: row.businessType,
      gstin: row.gstin,
      primaryCity: row.primaryCity,
      aadhaarLast4: row.aadhaarLast4,
      bankAccountLast4: row.bankAccountLast4,
      applicantName: row.applicantName,
      applicantPhone: row.applicantPhone,
      submittedAt: row.submittedAt?.toISOString() ?? null,
    }));
  }

  /**
   * Takes an application the wizard has finished.
   *
   * The status is set here, not read from the request: an applicant who could
   * send `status: "approved"` would approve themselves.
   */
  async submit(body: unknown, userId: string, reference: string) {
    const source = (body ?? {}) as Record<string, unknown>;

    const selling = (source.selling ?? {}) as Record<string, unknown>;
    const business = (source.business ?? {}) as Record<string, unknown>;
    const identity = (source.identity ?? {}) as Record<string, unknown>;
    const bank = (source.bank ?? {}) as Record<string, unknown>;

    const sellerTypes = Array.isArray(selling.selectedTypes)
      ? selling.selectedTypes.filter(
          (type): type is string => typeof type === 'string' && SELLER_TYPES.has(type),
        )
      : [];

    if (sellerTypes.length === 0) {
      throw new BadRequestError(
        'NO_SELLER_TYPE',
        'Choose at least one of materials, properties or services.',
      );
    }

    const gstin = trimmedOrNull(business.gstin)?.toUpperCase() ?? null;
    if (gstin !== null && gstin.length !== 15) {
      throw new BadRequestError('INVALID_GSTIN', 'A GSTIN is 15 characters.');
    }

    // A masked PAN is what the browser shows once one has been entered, and
    // "XXXXX1234X" passes the PAN pattern — X is an uppercase letter, so the
    // mask is structurally a valid PAN and the database CHECK would accept it
    // too. Storing it would put a PAN on file that can never be verified, so
    // an all-X prefix is dropped. Dropped rather than refused: a resubmission
    // that echoes back the mask should not be a dead end, and a missing PAN is
    // visible to whoever reviews it.
    const panNumber = trimmedOrNull(identity.panNumber)?.toUpperCase() ?? null;
    const isRealPan =
      panNumber !== null &&
      /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(panNumber) &&
      !panNumber.startsWith('XXXXX');
    const storablePan = isRealPan ? panNumber : null;

    const ifscCode = trimmedOrNull(bank.ifscCode)?.toUpperCase() ?? null;
    if (ifscCode !== null && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode)) {
      throw new BadRequestError('INVALID_IFSC', 'That is not a valid IFSC code.');
    }

    const application: NewSellerApplication = {
      userId,
      referenceNumber: reference,
      sellerTypes,
      businessName: trimmedOrNull(business.businessName),
      businessType: trimmedOrNull(business.businessType),
      gstin,
      primaryCity: trimmedOrNull(business.primaryCity) ?? trimmedOrNull(source.primaryCity),
      // Only ever the last four. The full number is not stored anywhere.
      aadhaarLast4: lastFourDigits(identity.aadhaarNumber),
      panNumber: storablePan,
      bankAccountLast4: lastFourDigits(bank.accountNumber),
      ifscCode,
      accountHolderName: trimmedOrNull(bank.accountHolderName),
      wizardData: pickWizardData(source),
      submittedAt: new Date(),
    };

    const saved = await this.repository.submit(application);

    return {
      referenceNumber: saved.referenceNumber,
      status: saved.status,
      sellerTypes: saved.sellerTypes,
      businessName: saved.businessName,
      submittedAt: saved.submittedAt?.toISOString() ?? null,
      reviewerFeedback: saved.reviewerFeedback,
    };
  }

  /**
   * An admin's decision on one application.
   *
   * Rejecting or asking for more without saying why leaves the applicant with
   * a status and no way to act on it, so a reason is required for both. An
   * approval needs none.
   */
  async review(input: {
    id: string;
    decision: unknown;
    feedback: unknown;
    adminUserId: string;
  }) {
    const decision = String(input.decision);
    if (!['approved', 'rejected', 'more_info_required'].includes(decision)) {
      throw new BadRequestError(
        'INVALID_DECISION',
        'Approve, reject, or ask for more information.',
      );
    }

    const feedback = typeof input.feedback === 'string' ? input.feedback.trim() : '';
    if (decision !== 'approved' && feedback === '') {
      throw new BadRequestError(
        'FEEDBACK_REQUIRED',
        'Say what is wrong, so the applicant can fix it.',
      );
    }

    const existing = await this.repository.findById(input.id);
    if (existing === null) {
      throw new NotFoundError('APPLICATION_NOT_FOUND', 'No such application.');
    }

    // A draft is something the applicant has not sent yet.
    if (existing.status === 'draft') {
      throw new ConflictError('NOT_SUBMITTED', 'That application has not been submitted yet.');
    }

    const saved = await this.repository.review({
      id: input.id,
      status: decision as 'approved' | 'rejected' | 'more_info_required',
      reviewerFeedback: feedback === '' ? null : feedback,
      reviewedBy: input.adminUserId,
    });

    if (saved === null) {
      throw new NotFoundError('APPLICATION_NOT_FOUND', 'No such application.');
    }

    return {
      id: saved.id,
      referenceNumber: saved.referenceNumber,
      status: saved.status,
      reviewerFeedback: saved.reviewerFeedback,
      applicantUserId: existing.userId,
      businessName: existing.businessName,
    };
  }
}
