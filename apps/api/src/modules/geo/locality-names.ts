/**
 * India Post office names, as the areas people call them.
 *
 * The dataset names offices, not places: "Vidyanagar S.O", "Navanagar B.O",
 * "Hubli H.O", sometimes "Gokul S.O (Dharwad)". The suffix says what kind of
 * office it is (sub, branch, head) and the bracket which town it is in —
 * neither is part of what someone types as their locality.
 */

/** Office-type suffixes, with or without dots: S.O, B.O, H.O, G.P.O, P.O, MDG, NDSO. */
const OFFICE_SUFFIX = /(?:^|\s+)(?:[SBH]\.?\s?O|G\.?\s?P\.?\s?O|P\.?\s?O|MDG|NDSO|NSH|NSD)\.?$/i;
const TRAILING_BRACKET = /\s*\([^)]*\)\s*$/;

function titleCase(words: string): string {
  return words.toLowerCase().replace(/(^|[\s.-])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase());
}

/** "VIDYANAGAR S.O (HUBLI)" → "Vidyanagar"; null when nothing is left. */
export function cleanOfficeName(officeName: string): string | null {
  const name = officeName
    .replace(TRAILING_BRACKET, '')
    .replace(OFFICE_SUFFIX, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length < 2) return null;
  // Some releases are in capitals; mixed case is someone's deliberate spelling.
  return name === name.toUpperCase() ? titleCase(name) : name;
}

/** One pincode's office names → its localities, distinct and alphabetical. */
export function localitiesFrom(officeNames: Iterable<string>): string[] {
  const byKey = new Map<string, string>();
  for (const officeName of officeNames) {
    const name = cleanOfficeName(officeName);
    if (name && !byKey.has(name.toLowerCase())) byKey.set(name.toLowerCase(), name);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'en-IN'));
}
