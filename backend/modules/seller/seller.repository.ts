import { desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { sellerApplications, users } from '../identity/identity.schema.js';

export interface NewSellerApplication {
  userId: string;
  referenceNumber: string;
  sellerTypes: string[];
  businessName: string | null;
  businessType: string | null;
  gstin: string | null;
  primaryCity: string | null;
  aadhaarLast4: string | null;
  panNumber: string | null;
  bankAccountLast4: string | null;
  ifscCode: string | null;
  accountHolderName: string | null;
  wizardData: Record<string, unknown>;
  submittedAt: Date;
}

export class SellerRepository {
  constructor(private readonly database: NodePgDatabase) {}

  async findForUser(userId: string) {
    const [row] = await this.database
      .select()
      .from(sellerApplications)
      .where(eq(sellerApplications.userId, userId))
      .limit(1);

    return row ?? null;
  }

  /**
   * One application per account, replaced if resubmitted.
   *
   * Someone who was rejected and fixes their details should not have to
   * create a second account, and two live applications from one person is not
   * a state anybody wants to review.
   */
  async submit(input: NewSellerApplication) {
    const [row] = await this.database
      .insert(sellerApplications)
      .values({ ...input, status: 'submitted' })
      .onConflictDoUpdate({
        target: sellerApplications.userId,
        set: {
          sellerTypes: input.sellerTypes,
          businessName: input.businessName,
          businessType: input.businessType,
          gstin: input.gstin,
          primaryCity: input.primaryCity,
          aadhaarLast4: input.aadhaarLast4,
          panNumber: input.panNumber,
          bankAccountLast4: input.bankAccountLast4,
          ifscCode: input.ifscCode,
          accountHolderName: input.accountHolderName,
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
  }

  /** For the admin queue. PAN is never sent out in full. */
  async listForReview(limit = 50) {
    return this.database
      .select({
        id: sellerApplications.id,
        referenceNumber: sellerApplications.referenceNumber,
        status: sellerApplications.status,
        sellerTypes: sellerApplications.sellerTypes,
        businessName: sellerApplications.businessName,
        businessType: sellerApplications.businessType,
        gstin: sellerApplications.gstin,
        primaryCity: sellerApplications.primaryCity,
        aadhaarLast4: sellerApplications.aadhaarLast4,
        bankAccountLast4: sellerApplications.bankAccountLast4,
        submittedAt: sellerApplications.submittedAt,
        applicantName: users.fullName,
        applicantPhone: users.phone,
      })
      .from(sellerApplications)
      .innerJoin(users, eq(users.id, sellerApplications.userId))
      .orderBy(desc(sellerApplications.submittedAt))
      .limit(limit);
  }
}
