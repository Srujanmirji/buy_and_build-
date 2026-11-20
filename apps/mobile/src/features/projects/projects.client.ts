import { zSearchProjectsResponse } from '@buybuild/contracts/schemas';
import type { ProjectSearchResult } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/** How many new projects Home shows in its row. */
const HOME_PROJECT_LIMIT = 10;

/**
 * Published new-build projects, newest first. No contact fields come back:
 * enquiries go through the reveal flow, like listings.
 */
export function searchProjects(city: string): Promise<ProjectSearchResult> {
  const query = [`limit=${HOME_PROJECT_LIMIT}`, city ? `city=${encodeURIComponent(city)}` : null]
    .filter(Boolean)
    .join('&');
  return apiRequest(`/v1/projects/search?${query}`, parsedWith(zSearchProjectsResponse), {
    anonymous: true,
    fallbackError: 'Could not load new projects.',
  });
}
