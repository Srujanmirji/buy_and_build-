import type { SubjectReportsStore } from '../reports/subject-reports.js';
import type { RevealsRepository } from './reveals.repository.js';
import type { RevealsService } from './reveals.service.js';

/**
 * Reports on leads. Whose lead it is comes from the service, the same answer
 * "Block this buyer" uses, so the two can never disagree.
 */
export function leadReportsStore(
  repository: Pick<
    RevealsRepository,
    'insertLeadReport' | 'listOpenLeadReports' | 'resolveLeadReports'
  >,
  reveals: Pick<RevealsService, 'lead'>,
): SubjectReportsStore {
  return {
    async report({ code, reporterUserId, reason, note }) {
      // Their own reveal is never their lead, so there is no 'own_page' here.
      const lead = await reveals.lead(reporterUserId, code);
      if (lead === null) return 'not_found';
      return repository.insertLeadReport({
        leadId: code,
        kind: lead.kind,
        reporterUserId,
        reason,
        note,
      });
    },
    listOpen: () => repository.listOpenLeadReports(),
    resolve: (input) => repository.resolveLeadReports(input),
  };
}
