import type { ThemeName } from './theme.ts';

/** Root screens by the start of their route name. The first match wins. */
const RULES: readonly (readonly [prefix: string, theme: ThemeName])[] = [
  ['(properties)', 'properties'],
  ['(materials)', 'materials'],
  ['(services)', 'services'],
  ['properties/', 'properties'],
  ['photos/', 'properties'],
  ['requirements', 'properties'],
  ['sell/property', 'properties'],
  ['become-pro', 'properties'],
  ['material/', 'materials'],
  ['shop/', 'materials'],
  ['checkout', 'materials'],
  ['services/', 'services'],
  ['sell/service', 'services'],
  ['sell/review', 'services'],
  ['sell/interest', 'services'],
  ['sell/work', 'services'],
  ['sell/add-job', 'services'],
  ['sell/verification', 'services'],
];

/**
 * The section a root screen belongs to. Null for a screen that belongs to none,
 * which then wears what is around it: the section's own colours for a screen
 * inside a tab ("account", "index"), and `neutral` at the root ("auth").
 */
export function themeOfRoute(name: string): ThemeName | null {
  return RULES.find(([prefix]) => name.startsWith(prefix))?.[1] ?? null;
}
