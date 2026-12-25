import { zEnquirySent, zPublicProject, zSearchProjectsResponse } from '@buybuild/contracts/schemas';
import type { EnquirySent, ProjectSearchResult, PublicProject } from '@buybuild/contracts/types';
import { apiRequest, parsedList, parsedWith } from '@/lib/api';
import { projectQuery, type ProjectFilters } from './projectSearch';

/** How many new projects Home shows in its row. */
const HOME_PROJECT_LIMIT = 10;

/**
 * Published new-build projects, newest first. No contact fields come back:
 * enquiries go through the reveal flow, like listings.
 */
function search(query: string) {
  return apiRequest(`/v1/projects/search?${query}`, parsedList(zSearchProjectsResponse), {
    anonymous: true,
    fallbackError: 'Could not load new projects.',
  });
}

export function searchProjects(city: string): Promise<ProjectSearchResult> {
  return search(
    [`limit=${HOME_PROJECT_LIMIT}`, city ? `city=${encodeURIComponent(city)}` : null]
      .filter(Boolean)
      .join('&'),
  );
}

/** One page of the all-projects list. */
export function searchProjectPage(
  filters: ProjectFilters,
  offset: number,
): Promise<ProjectSearchResult & { received: number }> {
  return search(projectQuery(filters, offset));
}

/** One project's page. No phone number is in it. */
export function getPublicProject(projectCode: string): Promise<PublicProject> {
  return apiRequest(
    `/v1/projects/public/${encodeURIComponent(projectCode)}`,
    parsedWith(zPublicProject),
    {
      anonymous: true,
      fallbackError: 'Could not load this project.',
    },
  );
}

/** A written question: the builder gets the buyer's name and number, and the buyer gets nothing of theirs. */
export function sendProjectEnquiry(projectCode: string, message: string): Promise<EnquirySent> {
  return apiRequest('/v1/contact-reveals/enquiries', parsedWith(zEnquirySent), {
    method: 'POST',
    body: { subjectType: 'project', subjectCode: projectCode, message },
    fallbackError: 'Could not send your enquiry.',
  });
}
