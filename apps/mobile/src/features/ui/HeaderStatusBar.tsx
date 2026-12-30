import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { palettes } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/**
 * A white clock over a blue or green top and in the dark theme, a dark one otherwise. `isOnAction`
 * is for a top in the main colour, whose orange takes a dark clock in both themes. Only the screen
 * in front may say: tabs behind it stay mounted.
 */
export function HeaderStatusBar({ isPale = false, isOnAction = false }: { isPale?: boolean; isOnAction?: boolean }) {
  const c = useColors();
  if (!useIsFocused()) return null;
  if (isOnAction && c.onAction === palettes.light.neutral.ink) return <StatusBar style="dark" />;
  return <StatusBar style={!isPale && c.onHeader === c.onInk ? 'light' : 'auto'} />;
}
