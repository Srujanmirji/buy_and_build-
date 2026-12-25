/** The rules of the neighbourhood filter. The chosen areas live in the route, so a search can be shared. */

/** The API's limits on the `area` list: how many, and how long all told. */
export const AREAS_MAX = 50;
const AREAS_LENGTH_MAX = 2000;

/** The most areas `/v1/geo/areas` sends, nearest first. */
const AREAS_LISTED_MAX = 200;

/** Under the sheet's search field when nothing matches `words` among the `listed` areas. */
export function noAreaWords(words: string, listed: number): string {
  return listed >= AREAS_LISTED_MAX
    ? `Only the ${AREAS_LISTED_MAX} nearest areas are listed, and “${words.trim()}” is not one of them.`
    : `No area matches “${words.trim()}”.`;
}

/**
 * The areas the route asks for. They are tied to the district they were chosen
 * in, so a new pincode or "all areas" never applies another district's.
 */
export function pickedAreas(
  areas: string | undefined,
  areasIn: string | undefined,
  city: string | null,
): string[] {
  if (city === null || areasIn !== city) return [];
  return (areas ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
    .slice(0, AREAS_MAX);
}

export function areaParams(picked: readonly string[], city: string | null) {
  return { areas: picked.join(','), areasIn: picked.length === 0 ? '' : (city ?? '') };
}

export function toggleArea(picked: readonly string[], name: string): string[] {
  if (picked.includes(name)) return picked.filter((each) => each !== name);
  const next = [...picked, name];
  const isTooMany = next.length > AREAS_MAX || next.join(',').length > AREAS_LENGTH_MAX;
  return isTooMany ? [...picked] : next;
}

/** The sheet's two groups: what is chosen, and the rest matching the words typed. */
export function areaGroups(all: readonly string[], picked: readonly string[], words: string) {
  const needle = words.trim().toLowerCase();
  return {
    chosen: [...picked],
    others: all.filter((name) => !picked.includes(name) && name.toLowerCase().includes(needle)),
  };
}

/** Where a filtered list is, for its heading. */
export function areaPlace(city: string | null, picked: readonly string[]): string | null {
  if (picked.length === 0) return city;
  return picked.length === 1 ? (picked[0] ?? city) : `${picked.length} areas of ${city}`;
}
