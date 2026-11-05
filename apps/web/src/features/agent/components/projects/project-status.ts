import type { OwnProject } from '@buybuild/contracts/types';

/** Where a builder's project is, in their words. */
export const PROJECT_STATUS_LABEL: Record<OwnProject['status'], string> = {
  draft: 'Draft — not sent',
  pending_review: 'Waiting for review',
  published: 'Live',
  changes_required: 'Changes needed',
  archived: 'Taken down',
};

export function isEditable(status: OwnProject['status']): boolean {
  return status === 'draft' || status === 'changes_required';
}
