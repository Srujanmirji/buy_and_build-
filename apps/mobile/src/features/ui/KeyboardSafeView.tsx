import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useKeyboardInset } from '@/lib/useKeyboardInset';

/**
 * Around a full-screen form's ScrollView. The scroll area ends at the top of
 * the Android keyboard, and Android then scrolls the focused field into it.
 */
export function KeyboardSafeView({ children }: { children: ReactNode }) {
  return <View style={[styles.fill, { paddingBottom: useKeyboardInset() }]}>{children}</View>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
