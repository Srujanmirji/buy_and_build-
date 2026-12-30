import { createContext, use } from 'react';
import { palettes, type Palette, type Scheme, type ThemeName } from './theme';

/** Set once per root screen by `sideSafeScreenLayout`; everything inside, sheets included, reads it. */
export const SectionTheme = createContext<ThemeName>('neutral');

/** Light or dark, set once at the root from what `appearance.ts` told the phone. */
export const SchemeContext = createContext<Scheme>('light');

export const useScheme = () => use(SchemeContext);

/** The colours of a section named out loud, or of the one this is drawn in. */
export function useColors(tone?: ThemeName): Palette {
  const own = use(SectionTheme);
  return palettes[useScheme()][tone ?? own];
}
