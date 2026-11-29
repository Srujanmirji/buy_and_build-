import { useColorScheme } from 'react-native';
import { palettes, type Palette } from './theme';

/**
 * The palette for the phone's light or dark setting. Shared components read
 * colours through this, so they follow the system once app.json allows dark.
 */
export function useColors(): Palette {
  return useColorScheme() === 'dark' ? palettes.dark : palettes.light;
}
