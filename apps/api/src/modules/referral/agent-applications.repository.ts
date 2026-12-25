import { and, asc, eq, exists, isNotNull, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import {
  agentApplicationDocuments,
  agentApplications,
  users,
} from '../identity/identity.schema.js';
import { requireActiveAccount } from '../identity/account-lock.js';
import { queueFileDeletion } from '../files/file-deletions.js';
import { lockApplicant } from '../identity/lock-applicant.js';
import type { Executor } from '../notifications/notifications.repository.js';
import { agents } from './referral.schema.js';

type AgentType = (typeof agentApplications.$inferInsert)['agentType'];

export interface NewAgentApplication {
  userId: string;
  referenceNumber: string;
  agentType: AgentType;
  aadhaarLast4: string | null;
  /** Never written: PANs are sealed (identity-numbers.ts). */
  panNumber: null;
  panEnc: string | null;
  panLast4: string | null;
  primaryCity: string | null;
  wizardData: Record<string, unknown>;
  submittedAt: Date;
}

export type AgentDecision = 'approved' | 'rejected' | 'more_info_required';

/** The agent's RERA registration: null clears it, undefined leaves it as it is. */
export type AgentRera = { number: string; state: string } | null | undefined;

/**
 * The columns a RERA change sets. Verification belongs to the number staff
 * checked: the same number keeps it, any other (or none) clears it. Compared
 * in the database against the stored value, so it holds whatever was read
 * before.
 */
function reraColumns(rera: AgentRera) {
  if (rera === undefined) return {};
  const number = rera?.number ?? null;
  const state = rera?.state ?? null;
  // Staff checked this number on this state's register; either changing means they have not.
  const same = sql`(${agentApplications.reraNumber} is not distinct from ${number} and ${agentApplications.reraState} is not distinct from ${state})`;
  return {
    reraNumber: number,
    reraState: state,
    reraVerifiedAt: sql`case when ${same} then ${agentApplications.reraVerifiedAt} end`,
    reraVerifiedBy: sql`case when ${same} then ${agentApplications.reraVerifiedBy} end`,
  };
}

/** For a new row, which has nothing verified to keep. */
function reraValues(rera: AgentRera) {
  return rera ? { reraNumber: rera.number, reraState: rera.state } : {};
}

const RERA_COLUMNS = {
  reraNumber: agentApplications.reraNumber,
  reraState: agentApplications.reraState,
  reraVerifiedAt: agentApplications.reraVerifiedAt,
};

const DOCUMENT_COLUMNS = {
  id: agentApplicationDocuments.id,
  kind: agentApplicationDocuments.kind,
  contentType: agentApplicationDocuments.contentType,
  sizeBytes: agentApplicationDocuments.sizeBytes,
  originalName: agentApplicationDocuments.originalName,
  uploadedAt: agentApplicationDocuments.uploadedAt,
};

/** No 0/O or 1/I: agents read these codes aloud to the people they refer. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * A new referral code, BNB plus six characters.
 *
 * ponytail: random with no retry — 32^6 is about a billion codes, so a clash
 * fails one approval (a 500 the admin can retry), not a payout. Add a retry
 * loop if agent numbers ever reach the hundreds of thousands.
 */
export function newAgentCode(random: () => number = Math.random): string {
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  }
  return `BNB${suffix}`;
}

/**
 * Agent applications, and the agent an approval creates.
 *
 * In the referral module rather than identity because approval writes
 * `referral.agents` — the row that gets paid — and that has to happen in the
 * same transaction as the decision.
 */
export class AgentApplicationsRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async findForUser(userId: string) {
    const [row] = await this.database
      .select()
      .from(agentApplications)
      .where(eq(agentApplications.userId, userId))
      .limit(1);

    return row ?? null;
  }

  /**
   * Whether this account is registered as an agent or builder: it has a
   * professional application in any status, draft and rejected included (user
   * decision 2026-12-13), not only an approved one. Builders apply as
   * builder_ or developer_representative, so one table answers both. An
   * account whose role is agent counts too, application or not.
   */
  async isRegisteredProfessional(userId: string): Promise<boolean> {
    const applied = this.database
      .select({ id: agentApplications.id })
      .from(agentApplications)
      .where(eq(agentApplications.userId, users.id));
    const [row] = await this.database
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, userId), or(eq(users.role, 'agent'), exists(applied))))
      .limit(1);
    return row !== undefined;
  }

  /**
   * Opens the account's application, or changes its agent type. The status is
   * left alone, so this never pulls a submitted application back to draft.
   */
  async saveDraft(input: { userId: string; agentType: AgentType; referenceNumber: string; rera?: AgentRera }) {
    const { rera, ...draft } = input;
    return this.database.transaction(async (tx) => {
      await requireActiveAccount(tx, input.userId);
      const [row] = await tx
        .insert(agentApplications)
        .values({ ...draft, ...reraValues(rera), status: 'draft' })
        .onConflictDoUpdate({
          target: agentApplications.userId,
          set: { agentType: input.agentType, ...reraColumns(rera), updatedAt: new Date() },
        })
        .returning();

      return row;
    });
  }

  /** One application per account, replaced on resubmission — as for sellers. */
  async submit(input: NewAgentApplication & { rera?: AgentRera }) {
    const { rera, ...application } = input;
    return this.database.transaction(async (tx) => {
      // Their account was deleted while this was on its way: keep none of it.
      await requireActiveAccount(tx, input.userId);
      const [row] = await tx
        .insert(agentApplications)
        .values({ ...application, ...reraValues(rera), status: 'submitted' })
        .onConflictDoUpdate({
          target: agentApplications.userId,
          set: {
            ...reraColumns(rera),
            agentType: input.agentType,
            aadhaarLast4: input.aadhaarLast4,
            panNumber: input.panNumber,
            panEnc: input.panEnc,
            panLast4: input.panLast4,
            primaryCity: input.primaryCity,
            wizardData: input.wizardData,
            status: 'submitted',
            submittedAt: input.submittedAt,
            // A resubmission is not yet re-reviewed.
            reviewerFeedback: null,
            reviewedBy: null,
            reviewedAt: null,
            updatedAt: new Date(),
          },
        })
        .returning();

      return row;
    });
  }

  /** An approved agent's own change. Null when the application is not approved. */
  async setRera(userId: string, rera: AgentRera) {
    return this.database.transaction(async (tx) => {
      await requireActiveAccount(tx, userId);
      const [row] = await tx
        .update(agentApplications)
        .set({ ...reraColumns(rera), updatedAt: new Date() })
        .where(and(eq(agentApplications.userId, userId), eq(agentApplications.status, 'approved')))
        .returning();
      return row ?? null;
    });
  }

  /**
   * Staff found the number on the state register, or take that back. Verifying
   * only touches the row while it still holds the number they checked. Null
   * when nothing changed: no such application, no number, or another number.
   */
  async setReraVerified(input: {
    id: string;
    isVerified: boolean;
    checkedNumber: string | null;
    checkedState: string | null;
    adminUserId: string;
  }) {
    const [row] = await this.database
      .update(agentApplications)
      .set(
        input.isVerified
          ? { reraVerifiedAt: new Date(), reraVerifiedBy: input.adminUserId }
          : { reraVerifiedAt: null, reraVerifiedBy: null },
      )
      .where(
        and(
          eq(agentApplications.id, input.id),
          input.checkedNumber === null
            ? isNotNull(agentApplications.reraNumber)
            : eq(agentApplications.reraNumber, input.checkedNumber),
          input.checkedState === null ? undefined : eq(agentApplications.reraState, input.checkedState),
        ),
      )
      .returning({ referenceNumber: agentApplications.referenceNumber, ...RERA_COLUMNS });
    return row ?? null;
  }

  async findById(id: string) {
    const [row] = await this.database
      .select({
        id: agentApplications.id,
        userId: agentApplications.userId,
        referenceNumber: agentApplications.referenceNumber,
        status: agentApplications.status,
        reraNumber: agentApplications.reraNumber,
      })
      .from(agentApplications)
      .where(eq(agentApplications.id, id))
      .limit(1);

    return row ?? null;
  }

  async listDocuments(applicationId: string) {
    return this.database
      .select(DOCUMENT_COLUMNS)
      .from(agentApplicationDocuments)
      .where(eq(agentApplicationDocuments.applicationId, applicationId))
      .orderBy(asc(agentApplicationDocuments.kind));
  }

  /** Saves a document, returning the storage key of whatever it replaced. */
  async saveDocument({
    userId,
    ...input
  }: {
    /** Whose application it is. */
    userId: string;
    applicationId: string;
    kind: string;
    storageKey: string;
    contentType: string;
    sizeBytes: number;
    originalName: string;
  }) {
    return this.database.transaction(async (tx) => {
      // Their account was deleted during the upload: its scans are already swept.
      await requireActiveAccount(tx, userId);
      const [previous] = await tx
        .select({ storageKey: agentApplicationDocuments.storageKey })
        .from(agentApplicationDocuments)
        .where(
          and(
            eq(agentApplicationDocuments.applicationId, input.applicationId),
            eq(agentApplicationDocuments.kind, input.kind),
          ),
        )
        .limit(1);

      const [row] = await tx
        .insert(agentApplicationDocuments)
        .values(input)
        .onConflictDoUpdate({
          target: [agentApplicationDocuments.applicationId, agentApplicationDocuments.kind],
          set: {
            storageKey: input.storageKey,
            contentType: input.contentType,
            sizeBytes: input.sizeBytes,
            originalName: input.originalName,
            uploadedAt: sql`now()`,
          },
        })
        .returning(DOCUMENT_COLUMNS);
      await queueFileDeletion(tx, [previous?.storageKey ?? null]);

      return { document: row, replacedKey: previous?.storageKey ?? null };
    });
  }

  async findDocument(id: string) {
    const [row] = await this.database
      .select({
        id: agentApplicationDocuments.id,
        applicationId: agentApplicationDocuments.applicationId,
        kind: agentApplicationDocuments.kind,
        storageKey: agentApplicationDocuments.storageKey,
        contentType: agentApplicationDocuments.contentType,
        originalName: agentApplicationDocuments.originalName,
      })
      .from(agentApplicationDocuments)
      .where(eq(agentApplicationDocuments.id, id))
      .limit(1);

    return row ?? null;
  }

  async removeDocument(id: string) {
    return this.database.transaction(async (tx) => {
      const [row] = await tx
        .delete(agentApplicationDocuments)
        .where(eq(agentApplicationDocuments.id, id))
        .returning({ storageKey: agentApplicationDocuments.storageKey });
      await queueFileDeletion(tx, [row?.storageKey ?? null]);

      return row?.storageKey ?? null;
    });
  }

  /** Approved agents, newest approval first, with the Buy N Build designation. */
  async listApproved(limit = 200, id?: string) {
    return this.database
      .select({
        id: agentApplications.id,
        referenceNumber: agentApplications.referenceNumber,
        displayName: sql<
          string | null
        >`${agentApplications.wizardData} -> 'professional' ->> 'publicDisplayName'`,
        applicantName: users.fullName,
        primaryCity: agentApplications.primaryCity,
        reviewedAt: agentApplications.reviewedAt,
        bnbVerifiedAt: agentApplications.bnbVerifiedAt,
        bnbVerifiedReason: agentApplications.bnbVerifiedReason,
        ...RERA_COLUMNS,
      })
      .from(agentApplications)
      .innerJoin(users, eq(agentApplications.userId, users.id))
      .where(
        and(eq(agentApplications.status, 'approved'), id === undefined ? undefined : eq(agentApplications.id, id)),
      )
      .orderBy(sql`${agentApplications.reviewedAt} desc nulls last`)
      .limit(limit);
  }

  /**
   * Grants or clears the designation, on an approved application only. False
   * when there is no such approved application, so nothing changed.
   */
  async setDesignation(input: { id: string; grant: boolean; reason: string; adminUserId: string }) {
    const updated = await this.database
      .update(agentApplications)
      .set(
        input.grant
          ? { bnbVerifiedAt: new Date(), bnbVerifiedBy: input.adminUserId, bnbVerifiedReason: input.reason }
          : { bnbVerifiedAt: null, bnbVerifiedBy: null, bnbVerifiedReason: null },
      )
      .where(and(eq(agentApplications.id, input.id), eq(agentApplications.status, 'approved')))
      .returning({ id: agentApplications.id });
    return updated.length > 0;
  }

  /** Waiting on a decision. PAN goes out as its last four only. */
  async listForReview(limit = 100) {
    return this.database
      .select({
        id: agentApplications.id,
        referenceNumber: agentApplications.referenceNumber,
        agentType: agentApplications.agentType,
        status: agentApplications.status,
        primaryCity: agentApplications.primaryCity,
        aadhaarLast4: agentApplications.aadhaarLast4,
        // Sealed rows keep their last four; rows from before sealing, until the
        // backfill reaches them, are read from the plain column.
        panLast4: sql<
          string | null
        >`coalesce(${agentApplications.panLast4}, right(${agentApplications.panNumber}, 4))`,
        displayName: sql<
          string | null
        >`${agentApplications.wizardData} -> 'professional' ->> 'publicDisplayName'`,
        applicantName: users.fullName,
        applicantPhone: users.phone,
        submittedAt: agentApplications.submittedAt,
        ...RERA_COLUMNS,
      })
      .from(agentApplications)
      .innerJoin(users, eq(agentApplications.userId, users.id))
      .where(sql`${agentApplications.status} not in ('draft', 'approved', 'rejected')`)
      .orderBy(asc(agentApplications.submittedAt))
      .limit(limit);
  }

  /**
   * Records the decision, and on approval creates the agent it grants.
   *
   * One transaction: an approved application with no agent behind it is an
   * account told it can earn that cannot, and the referral code it would be
   * paid through does not exist.
   *
   * Approving twice is safe. An existing agent row keeps its code — codes are
   * already printed on listings — and is only marked approved; a removal an
   * admin made stays made.
   */
  async review(
    input: {
      id: string;
      status: AgentDecision;
      /** The status the reviewer decided on. Anything else means somebody got there first. */
      expectedStatus: string;
      reviewerFeedback: string | null;
      reviewedBy: string;
      newCode: string;
    },
    alsoInTransaction?: (
      tx: Executor,
      reviewed: { userId: string; referenceNumber: string; reviewerFeedback: string | null },
    ) => Promise<void>,
  ) {
    return this.database.transaction(async (tx) => {
      const [application] = await tx
        .select({ userId: agentApplications.userId })
        .from(agentApplications)
        .where(eq(agentApplications.id, input.id));
      if (application === undefined) return null;
      const { canBeTold } = await lockApplicant(tx, application.userId, input.status);

      const [row] = await tx
        .update(agentApplications)
        .set({
          status: input.status,
          reviewerFeedback: input.reviewerFeedback,
          reviewedBy: input.reviewedBy,
          reviewedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(agentApplications.id, input.id),
            sql`${agentApplications.status}::text = ${input.expectedStatus}`,
          ),
        )
        .returning({
          id: agentApplications.id,
          userId: agentApplications.userId,
          referenceNumber: agentApplications.referenceNumber,
          status: agentApplications.status,
          reviewerFeedback: agentApplications.reviewerFeedback,
          wizardData: agentApplications.wizardData,
        });

      if (row === undefined) return null;
      if (alsoInTransaction && canBeTold) await alsoInTransaction(tx, row);
      if (row.status !== 'approved') return { ...row, agentCode: null };

      const [user] = await tx
        .select({ fullName: users.fullName })
        .from(users)
        .where(eq(users.id, row.userId));

      const professional = (row.wizardData as { professional?: { publicDisplayName?: unknown } })
        .professional;
      const displayName =
        typeof professional?.publicDisplayName === 'string'
          ? professional.publicDisplayName.trim()
          : '';

      const [agent] = await tx
        .insert(agents)
        .values({
          code: input.newCode,
          userId: row.userId,
          agentName: displayName || user?.fullName || row.referenceNumber,
          isApproved: true,
        })
        .onConflictDoUpdate({
          target: agents.userId,
          set: { isApproved: true, updatedAt: new Date() },
        })
        .returning({ code: agents.code });

      return { ...row, agentCode: agent?.code ?? null };
    });
  }
}
