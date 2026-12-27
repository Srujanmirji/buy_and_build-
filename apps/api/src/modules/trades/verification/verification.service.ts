import type { StaffRole } from '@buybuild/contracts/types';
import { hasAnyStaffRole } from '../../identity/staff-roles.js';
import type { Readable } from 'node:stream';

import type { AuditRepository } from '../../admin/audit.repository.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../../platform/http/app-error.js';
import { logIdentityAccessFirst } from '../../admin/identity-access-log.js';
import { maskPan, openPan, panContext, sealPan } from '../../identity/identity-numbers.js';
import type { StorageService } from '../../../platform/storage/storage.service.js';
import { stripPaperMetadata } from '../../../platform/storage/strip-metadata.js';
import type { ServicesRepository } from '../work/services.repository.js';
import { OWNER_MANAGEABLE } from '../work/services.service.js';
import { checksFor, isCheckKind, normalReference, type CheckKind } from './verification-rules.js';
import { VerificationRepository, type CheckRow } from './verification.repository.js';
import { refuseOwnReview } from '../../identity/refuse-own-review.js';

type Storage = Pick<StorageService, 'read' | 'remove' | 'save'>;
type Provider = NonNullable<Awaited<ReturnType<ServicesRepository['provider']>>>;

const missing = (): never => {
  throw new NotFoundError('SERVICE_NOT_FOUND', 'No such service record.');
};
function manageableBy(provider: Provider | undefined, userId: string): provider is Provider {
  return !!provider && OWNER_MANAGEABLE.has(provider.status) && provider.postedByUserId === userId;
}
const noCheck = (): never => {
  throw new NotFoundError('CHECK_NOT_FOUND', 'No such check.');
};
function kindOf(value: string): CheckKind {
  if (!isCheckKind(value))
    throw new BadRequestError(
      'UNKNOWN_CHECK_KIND',
      'Send a PAN card, a GSTIN, a trade licence or a Council of Architecture number.',
    );
  return value;
}

/**
 * A check as its owner and our team see it. Never on a public page. An
 * identity check's PAN is shown by its last four only, also on rows from
 * before sealing; an admin who needs it whole asks, and that is logged.
 */
function shown(row: CheckRow) {
  // A plain PAN is always the newer: the current code never writes one, so it
  // came from before sealing, or from the previous release during a deploy.
  const last4 = row.reference ? row.reference.slice(-4) : row.referenceLast4;
  return {
    kind: row.kind as CheckKind,
    reference: row.kind === 'identity' ? maskPan(last4 ?? '') : (row.reference ?? ''),
    fileName: row.fileName,
    status: row.status as 'pending' | 'approved' | 'rejected',
    reviewerNote: row.reviewerNote,
    uploadedAt: row.uploadedAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
  };
}

/** Owners send the evidence behind the Verified badge; our team decides on each piece. */
export class VerificationService {
  constructor(
    private readonly store: ServicesRepository,
    private readonly storage: Storage,
    private readonly audit?: Pick<AuditRepository, 'record'> &
      Partial<Pick<AuditRepository, 'recordBefore'>>,
  ) {}

  async mine(userId: string, providerId: string) {
    return this.summary(await this.owned(userId, providerId));
  }

  async forReview(providerId: string) {
    return this.summary((await this.store.provider(providerId)) ?? missing());
  }

  /**
   * The reference is checked before the file is stored, and a file stored
   * before a write that then fails is removed: nothing is left behind.
   */
  async upload(
    userId: string,
    providerId: string,
    kindName: string,
    rawReference: string,
    bytes: Buffer,
    contentType: string,
    fileName: string,
  ) {
    const kind = kindOf(kindName);
    const reference = normalReference(kind, rawReference);
    if (!reference)
      throw new BadRequestError(
        'INVALID_REFERENCE',
        'That number doesn’t look right. Check it and send it again.',
      );
    await this.owned(userId, providerId);

    // A PAN is sealed before anything is stored; the plain column is never written.
    const sealed =
      kind === 'identity'
        ? (({ panEnc, panLast4 }) => ({
            reference: null,
            referenceEnc: panEnc,
            referenceLast4: panLast4,
          }))(sealPan(reference, panContext.providerCheck(providerId)))
        : { reference, referenceEnc: null, referenceLast4: null };

    const stored = await this.storage.save('kyc', stripPaperMetadata(bytes, contentType), contentType);
    let saved: Awaited<ReturnType<VerificationRepository['put']>>;
    try {
      saved = await this.store.transaction(async (tx) => {
        // Again under the lock: an account deletion that archived the business
        // in the meantime has already swept its checks, and would miss this one.
        if (!manageableBy(await tx.lockProvider(providerId), userId)) missing();
        const checks = new VerificationRepository(tx.executor);
        const result = await checks.put({
          providerId,
          kind,
          ...sealed,
          storageKey: stored.key,
          fileName: fileName.replace(/[/\\]/g, '').trim().slice(0, 120) || 'document',
        });
        await checks.refreshBadge(providerId);
        return result;
      });
    } catch (error) {
      await this.storage.remove(stored.key);
      throw error;
    }
    // Queued with the new file's row, so a failure here is tried again.
    if (saved.replacedKey) await this.storage.remove(saved.replacedKey);
    return shown(saved.check);
  }

  /** The owner's file, or our team's view of it. Anyone else gets the same 404 as no file. */
  async file(
    viewer: { id: string; staffRoles: readonly StaffRole[] },
    providerId: string,
    kindName: string,
  ): Promise<{ stream: Readable; contentType: string; sizeBytes: number; fileName: string }> {
    if (!isCheckKind(kindName)) return noCheck();
    const provider = await this.store.provider(providerId);
    const isTeam = hasAnyStaffRole(viewer.staffRoles, ['verifier']);
    if (!provider || (!isTeam && provider.postedByUserId !== viewer.id))
      return noCheck();
    const row =
      (await new VerificationRepository(this.store.executor).find(providerId, kindName)) ??
      noCheck();
    // Our team opening someone's evidence is logged, and logged first: no
    // record, no file. The owner looking at their own is not.
    if (provider.postedByUserId !== viewer.id) {
      await logIdentityAccessFirst(this.audit ?? {}, {
        action: 'provider.check_file_viewed',
        actorUserId: viewer.id,
        subjectType: 'provider',
        subjectId: providerId,
        detail: { kind: kindName },
      });
    }
    return { ...(await this.storage.read(row.storageKey)), fileName: row.fileName };
  }

  /**
   * The full PAN on a business's identity check, for an admin checking it
   * against the card. Logged before it is opened: no record, no number.
   */
  async revealReference(adminId: string, providerId: string): Promise<string> {
    const row =
      (await new VerificationRepository(this.store.executor).find(providerId, 'identity')) ??
      noCheck();
    await logIdentityAccessFirst(this.audit ?? {}, {
      action: 'provider.check_reference_viewed',
      actorUserId: adminId,
      subjectType: 'provider',
      subjectId: providerId,
      detail: { kind: 'identity' },
    });
    // A plain PAN is the newer (see shown()), until the backfill seals it.
    if (row.reference) return row.reference;
    if (row.referenceEnc) return openPan(row.referenceEnc, panContext.providerCheck(providerId));
    return noCheck();
  }

  /** Approving needs a file to have been sent; rejecting needs a note the owner can act on. */
  async decide(
    adminId: string,
    providerId: string,
    kindName: string,
    input: { status: 'approved' | 'rejected'; note?: string; uploadedAt: string },
    reviewerStaffRoles?: readonly StaffRole[],
  ) {
    const kind = kindOf(kindName);
    const provider = await this.store.provider(providerId);
    if (provider) refuseOwnReview(provider.postedByUserId, adminId, reviewerStaffRoles);
    const note = input.note?.trim() || null;
    if (input.status === 'rejected' && (note?.length ?? 0) < 10)
      throw new BadRequestError(
        'REVIEW_NOTE_REQUIRED',
        'Tell the owner what to fix, in at least 10 characters.',
      );

    const row = await this.store.transaction(async (tx) => {
      if (!(await tx.lockProvider(providerId))) missing();
      const checks = new VerificationRepository(tx.executor);
      const decided = await checks.decide(providerId, kind, {
        status: input.status,
        note,
        adminId,
        uploadedAt: new Date(input.uploadedAt),
      });
      if (!decided) {
        if (!(await checks.find(providerId, kind)))
          throw new ConflictError(
            'NO_FILE_TO_CHECK',
            'The owner hasn’t sent anything for this check yet.',
          );
        // The decision is on the file the admin opened, never one sent since.
        throw new ConflictError(
          'CHECK_CHANGED',
          'The owner sent a new file since you opened this one. Look at the new file first.',
        );
      }
      await checks.refreshBadge(providerId);
      return decided;
    });
    await this.audit?.record({
      action: input.status === 'approved' ? 'provider.check_approved' : 'provider.check_rejected',
      actorUserId: adminId,
      subjectType: 'provider',
      subjectId: providerId,
      detail: { kind, note },
    });
    return shown(row);
  }

  private async owned(userId: string, providerId: string): Promise<Provider> {
    const provider = await this.store.provider(providerId);
    if (!manageableBy(provider, userId)) return missing();
    return provider;
  }

  private async summary(provider: Provider) {
    const expertTypes = (await this.store.profile(provider.id))?.expertTypes ?? [];
    const rows = await new VerificationRepository(this.store.executor).list(provider.id);
    return {
      kinds: checksFor(provider.category, expertTypes),
      checks: rows.map(shown),
      isVerified: provider.isVerified,
    };
  }
}
