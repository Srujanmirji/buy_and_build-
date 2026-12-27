import { createContext, use } from 'react';
import { palettes, type Palette, type ThemeName } from './theme';

/** Set once per root screen by `sideSafeScreenLayout`; everything inside, sheets included, reads it. */
export const SectionTheme = createContext<ThemeName>('neutral');

/** The colours of the section this is drawn in. */
export function useColors(): Palette {
  return palettes[use(SectionTheme)];
}
