import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StickyAction } from '@/features/ui/StickyAction';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

export const FORM_TITLE = 'What do you want?';

interface Props {
  title?: string;
  /** A cross for the form and what follows it; an arrow otherwise. */
  leading?: 'back' | 'close';
  children: ReactNode;
  /** The pinned buttons. */
  foot?: ReactNode;
  /** The one that stands beside them, narrower. */
  footSide?: ReactNode;
}

/** A requirements screen that is only a message or still loading: the way out stays above it. */
export function RequirementsPage({ title, leading = 'back', children, foot, footSide }: Props) {
  const c = useColors();
  const bottomInset = useBottomInset();
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/requirements'));
  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScreenHeader leading={leading} onLeading={leave} title={title} isPinned />
      <ScrollView
        style={styles.screen}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: foot ? 24 : 24 + bottomInset }]}
      >
        {children}
      </ScrollView>
      {foot ? <StickyAction secondary={footSide}>{foot}</StickyAction> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1 },
});
