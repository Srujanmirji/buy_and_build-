import type { AgentApplicationReview } from '@buybuild/contracts/types';
import { fetchAgentApplicationDocuments } from '../admin.api';
import { AgentReraCheckbox } from './AgentReraCheckbox';
import { ApplicationDocuments, DECIDED, DecisionPanel, type Decision } from './ApplicationReview';

const agentFileUrl = (documentId: string) =>
  `/v1/agent-applications/admin/documents/${documentId}/file`;

/** Reviewable until a decision is made; "more info" waits on the applicant, so it can only be closed. */
const OPEN = new Set(['submitted', 'identity_review', 'professional_review', 'more_info_required']);

interface AgentApplicationCardProps {
  application: AgentApplicationReview;
  onDecide: (id: string, decision: Decision, feedback: string) => Promise<void>;
}

/**
 * One agent application. Approving it creates the referral agent — the
 * account paid for every approved listing — so check the name against the PAN
 * scan before you do.
 */
export function AgentApplicationCard({ application, onDecide }: AgentApplicationCardProps) {
  return (
    <li className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
            {application.referenceNumber}
          </span>
          <span
            className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${
              DECIDED[application.status] ?? 'bg-amber-100 text-amber-900 border-amber-200'
            }`}
          >
            {application.status.replace(/_/g, ' ')}
          </span>
        </div>

        <p className="font-heading font-black text-base text-slate-900 mt-2">
          {application.displayName ?? application.applicantName ?? 'Name not given'}
        </p>
        <p className="text-xs text-slate-600 font-semibold mt-1">
          {application.applicantName ?? 'Account name not set'} · {application.applicantPhone}
          {application.primaryCity ? ` · ${application.primaryCity}` : ''}
          {` · ${application.agentType.replace(/_/g, ' ')}`}
        </p>
        <p className="text-xs text-slate-500 font-medium mt-1">
          {/* Last four only — the full numbers never leave the server. */}
          {application.aadhaarLast4 ? `Aadhaar ending ${application.aadhaarLast4}` : 'No Aadhaar'}
          {application.panLast4 ? ` · PAN ending ${application.panLast4}` : ' · no PAN'}
          {application.submittedAt
            ? ` · submitted ${new Date(application.submittedAt).toLocaleDateString('en-IN')}`
            : ''}
        </p>
        <AgentReraCheckbox
          key={`${application.reraNumber}|${application.reraState}|${application.reraVerifiedAt}`}
          applicationId={application.id}
          reraNumber={application.reraNumber ?? null}
          reraState={application.reraState ?? null}
          reraVerifiedAt={application.reraVerifiedAt ?? null}
        />
        <ApplicationDocuments
          applicationId={application.id}
          load={fetchAgentApplicationDocuments}
          fileUrl={agentFileUrl}
        />
      </div>

      {OPEN.has(application.status) && (
        <DecisionPanel
          // A new status starts afresh: the last decision's reason must not go out with the next.
          key={application.status}
          applicationId={application.id}
          canOnlyReject={application.status === 'more_info_required'}
          onDecide={onDecide}
        />
      )}
    </li>
  );
}
