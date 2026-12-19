/** More words than this narrow nothing a buyer would notice, and each one costs. */
const MAX_WORDS = 8;

/**
 * What somebody typed, as patterns that must all match somewhere: "jaquar
 * mixer" finds "Jaquar Florentine Basin Mixer", which the phrase as typed
 * does not. A % or _ in it is a character, not a wildcard.
 */
export function searchWords(typed: string): string[] {
  return [...new Set(typed.toLowerCase().split(/[\s,]+/).filter((word) => word !== ''))]
    .slice(0, MAX_WORDS)
    .map((word) => `%${word.replace(/[\\%_]/g, '\\$&')}%`);
}
