import { colors, type Palette } from './theme';

/** The app's one palette. A hook only because about ninety files already call it as one. */
export function useColors(): Palette {
  return colors;
}
