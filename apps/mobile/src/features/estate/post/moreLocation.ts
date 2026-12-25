import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';

/**
 * "More about the location". The API sends project, tower, sub-locality, landmark
 * and directions to anybody; the unit number and full address only to their owner.
 */

/** Project names shown at once; the field still takes any name. */
const PROJECT_SUGGESTIONS = 8;
/** Below this every project in the city would match. */
export const MIN_PROJECT_SEARCH = 2;

interface SuggestedProject {
  name: string;
  localityPublic: string;
}

export const unitLabel = (category: OwnerListingDraft['category']): string =>
  category === 'plot' ? 'Plot no.' : 'Unit no.';

const joined = (parts: readonly string[]): string =>
  parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');

/** "Sample Enclave, Keshwapur" once a project is named, else the locality and city. */
export function buyersSee(draft: OwnerListingDraft): string {
  return draft.projectName.trim()
    ? joined([draft.projectName, draft.locality])
    : joined([draft.locality, draft.city]);
}

/** Where it is, as the review says it: the public part first, what only the owner sees last and marked. */
export function locationLines(draft: OwnerListingDraft): string[] {
  const unit = draft.unitNoPrivate.trim();
  const secret = joined([
    unit ? `${unitLabel(draft.category)} ${unit}` : '',
    draft.exactAddressPrivate,
  ]);
  return [
    joined([draft.projectName, draft.towerName, draft.subLocality, draft.locality, draft.city]),
    draft.landmark.trim() && `Landmark: ${draft.landmark.trim()}`,
    draft.directions.trim() && `Directions: ${draft.directions.trim()}`,
    secret && `Only you and our team: ${secret}`,
  ].filter(Boolean);
}

/** None once one of the names is in the field. */
export function projectSuggestions<T extends SuggestedProject>(
  projects: readonly T[],
  typed: string,
): T[] {
  const name = typed.trim().toLowerCase();
  if (
    name.length < MIN_PROJECT_SEARCH ||
    projects.some((project) => project.name.toLowerCase() === name)
  )
    return [];
  return projects.slice(0, PROJECT_SUGGESTIONS);
}

export function pickedProject(
  draft: OwnerListingDraft,
  project: SuggestedProject,
): Partial<OwnerListingDraft> {
  return draft.locality.trim()
    ? { projectName: project.name }
    : { projectName: project.name, locality: project.localityPublic };
}
