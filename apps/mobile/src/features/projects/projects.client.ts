import { zOwnProject, zPublicProject, zSearchProjectsResponse } from '@buybuild/contracts/schemas';
import type { OwnProject, ProjectSearchResult, PublicProject } from '@buybuild/contracts/types';
import { apiRequest, parsedList, parsedWith } from '@/lib/api';
import { projectQuery, type ProjectFilters } from './projectSearch';

/** How many new projects Home shows in its row. */
const HOME_PROJECT_LIMIT = 10;

/**
 * Published new-build projects, newest first. No contact fields come back:
 * enquiries go through the reveal flow, like listings.
 */
function search(query: string, signal?: AbortSignal) {
  return apiRequest(`/v1/projects/search?${query}`, parsedList(zSearchProjectsResponse), {
    anonymous: true,
    fallbackError: 'Could not load new projects.',
    signal,
  });
}

export function searchProjects(city: string, signal?: AbortSignal): Promise<ProjectSearchResult> {
  return search(
    [`limit=${HOME_PROJECT_LIMIT}`, city ? `city=${encodeURIComponent(city)}` : null]
      .filter(Boolean)
      .join('&'),
    signal,
  );
}

/** One page of the all-projects list. */
export function searchProjectPage(
  filters: ProjectFilters,
  offset: number,
  signal?: AbortSignal,
): Promise<ProjectSearchResult & { received: number }> {
  return search(projectQuery(filters, offset), signal);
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

/** The signed-in builder's own projects, in every state; empty for everyone else. */
export function listMyProjects(): Promise<OwnProject[]> {
  const project = parsedWith(zOwnProject);
  return apiRequest(
    '/v1/projects/mine',
    // Not `parsedList`: these are the person's own. Anything but a list fails here too.
    (json) => (json as unknown[]).map(project),
    { fallbackError: 'Could not load your projects.' },
  );
}
