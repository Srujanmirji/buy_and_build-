/** A project's page: the app's route is the website's path, so their links are the same. */
export function projectPath(projectCode: string): `/properties/projects/${string}` {
  return `/properties/projects/${encodeURIComponent(projectCode)}`;
}
