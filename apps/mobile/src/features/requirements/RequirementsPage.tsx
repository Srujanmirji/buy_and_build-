import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { useColors } from '@/lib/useColors';

/** A requirements screen that is only a message or still loading: Back stays above it. */
export function RequirementsPage({ title, children }: { title?: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScreenHeader leading="back" title={title} isPinned />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>{children}</ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 }, content: { flexGrow: 1 } });
