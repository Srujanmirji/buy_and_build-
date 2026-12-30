import assert from 'node:assert/strict';
import test from 'node:test';

import { ListingReportsService } from '../estate/reports/listing-reports.service.js';
import { PageReportsService } from '../estate/reports/page-reports.service.js';
import { MAX_OPEN_REPORTS, SubjectReportsService } from './subject-reports.js';

const reported = Array.from({ length: MAX_OPEN_REPORTS + 1 }, (_, index) => ({
  subjectId: `subject-${index}`,
  listingId: `listing-${index}`,
  reason: 'abusive',
  notes: [],
  createdAt: new Date(0),
  firstReportedAt: new Date(0),
}));
const repository = {
  listOpen: async () => reported,
  listReviewed: async () => ({ rows: [], media: [] }),
} as never;

test('every staff report list answers with at most the set number', async () => {
  for (const service of [
    new SubjectReportsService('material', repository),
    new PageReportsService(repository),
    new ListingReportsService(repository),
  ])
    assert.equal((await service.openReports()).length, MAX_OPEN_REPORTS);
});
