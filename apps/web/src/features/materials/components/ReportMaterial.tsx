import type { ReportPageRequest } from '@buybuild/contracts/types';
import { reportMaterial } from '../../../shared/api/reports.api';
import { ReportOrBlock, type ReportReason } from '../../../shared/components/ReportOrBlock';

const REASONS: ReportReason<ReportPageRequest['reason']>[] = [
  { value: 'wrong_info', label: 'Wrong details', hint: 'The grade, size, unit or price does not match the product.' },
  { value: 'not_genuine', label: 'Not genuine', hint: 'A fake or copied brand, or not what was delivered.' },
  { value: 'abusive', label: 'Abusive or spam', hint: 'Offensive pictures or text, or a seller who is rude or threatening.' },
];

/** "Report" on a material's page. Nobody to block: the catalogue is ours. */
export function ReportMaterial({ skuCode }: { skuCode: string }) {
  return (
    <ReportOrBlock
      noun="material"
      returnPath={`/materials/${skuCode}`}
      report={{ reasons: REASONS, send: (body) => reportMaterial(skuCode, body) }}
    />
  );
}
