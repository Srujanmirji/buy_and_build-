import type { ReportPageRequest } from '@buybuild/contracts/types';
import { reportBuilder, reportProject } from '../../../shared/api/projects.api';
import { ReportOrBlock, type ReportReason } from '../../../shared/components/ReportOrBlock';

const REASONS: ReportReason<ReportPageRequest['reason']>[] = [
  {
    value: 'wrong_info',
    label: 'Wrong details',
    hint: 'The prices, units, dates or place do not match.',
  },
  {
    value: 'not_genuine',
    label: 'Not genuine',
    hint: 'A fake project, or a RERA number that is not theirs.',
  },
  {
    value: 'abusive',
    label: 'Abusive or spam',
    hint: 'Rude, threatening or repeated unwanted calls or messages.',
  },
];

/** "Report or block" on a project's page. */
export function ReportProject({ projectCode }: { projectCode: string }) {
  return (
    <ReportOrBlock
      noun="project"
      returnPath={`/properties/projects/${projectCode}`}
      report={{ reasons: REASONS, send: (body) => reportProject(projectCode, body) }}
      block={{ from: 'project', ref: projectCode, whom: 'this builder' }}
    />
  );
}

/** "Report or block" on a builder's page. */
export function ReportBuilder({ slug }: { slug: string }) {
  return (
    <ReportOrBlock
      noun="builder"
      returnPath={`/properties/builders/${slug}`}
      report={{ reasons: REASONS, send: (body) => reportBuilder(slug, body) }}
      block={{ from: 'builder', ref: slug, whom: 'this builder' }}
    />
  );
}
