import { palettes, type Palette, type ThemeName } from '../../lib/theme.ts';

/** A section named out loud, where one screen shows more than its own (the tiles on Home). `neutral` is outside the three. */
export type SectionTone = ThemeName;

export function toneColors(tone: SectionTone): Palette {
  return palettes[tone];
}
