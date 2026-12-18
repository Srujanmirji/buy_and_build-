/** A project's page on the website; the app has no project screen of its own. */
export function projectSitePath(projectCode: string): string {
  return `/properties/projects/${encodeURIComponent(projectCode)}`;
}

/** `open` is `openSitePage` in the app; passed in so this stays testable without react-native. */
export function openProjectOnSite(projectCode: string, open: (path: string) => void): void {
  open(projectSitePath(projectCode));
}
