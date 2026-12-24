import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { pageEdge, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

export const FORM_LABEL = 'What you are looking for';

/** The words beside Back. In `ScreenHeader`'s right slot, `flex` puts them next to the button. */
export function BackLabel({ words }: { words: string }) {
  const c = useColors();
  return (
    <Text style={[textStyles.label, styles.label, { color: c.ink }]} accessibilityRole="header">
      {words}
    </Text>
  );
}

interface Props {
  /** A page's big title on the blue tint, as the list under it has. */
  title?: string;
  /** Small words beside a grey Back, on a white page. */
  label?: string;
  children: ReactNode;
}

/** A requirements screen that is only a message or still loading: Back stays above it. */
export function RequirementsPage({ title, label, children }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/requirements'));
  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      {title ? (
        <ScreenHeader tone="properties" leading="back" title={title} isPinned />
      ) : (
        <View style={[styles.row, { paddingTop: insets.top + 8 }]}>
          <RoundIconButton icon="chevronLeft" label="Back" variant="onPage" onPress={back} />
          {label ? <BackLabel words={label} /> : null}
        </View>
      )}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: bottomInset }]}
      >
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: pageEdge },
  label: { flex: 1 },
  content: { flexGrow: 1 },
});
