import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColors } from '@/lib/useColors';

/** A white clock over a blue or green top, a dark one otherwise. Only the screen in front may say: tabs behind it stay mounted. */
export function HeaderStatusBar({ isPale = false }: { isPale?: boolean }) {
  const c = useColors();
  return useIsFocused() ? (
    <StatusBar style={!isPale && c.onHeader === c.onInk ? 'light' : 'dark'} />
  ) : null;
}
