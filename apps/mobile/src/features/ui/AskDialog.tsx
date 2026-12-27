import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Over the whole screen and any sheet that is up: iPhone will not present a `Modal` over another one. */
export function Overlay({
  isVisible,
  onClose,
  children,
}: {
  isVisible: boolean;
  /** Android Back. */
  onClose: () => void;
  children: ReactNode;
}) {
  if (process.env.EXPO_OS === 'ios') {
    return isVisible ? (
      <FullWindowOverlay unstable_accessibilityContainerViewIsModal>{children}</FullWindowOverlay>
    ) : null;
  }
  return (
    <Modal
      visible={isVisible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      {children}
    </Modal>
  );
}

/** The white card in the middle of an `Overlay`: a question, what it does, and the answers one under the other. */
export function AskDialog({
  title,
  message,
  about,
  problem,
  onClose,
  children,
}: {
  title: string;
  /** Above the message: the thing being acted on. */
  about?: ReactNode;
  message: string;
  /** Why the last try failed. */
  problem?: string;
  onClose: () => void;
  /** The buttons. */
  children: ReactNode;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: c.sheetScrim }]}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close"
      />
      <View
        style={[styles.card, { backgroundColor: c.page }]}
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
      >
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
            {title}
          </Text>
          {about}
          <Text style={[textStyles.body, { color: c.ink }]}>{message}</Text>
          {problem ? (
            <Text
              style={[textStyles.body, { color: c.danger }]}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
            >
              {problem}
            </Text>
          ) : null}
          <View style={styles.answers}>{children}</View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '100%',
    alignSelf: 'center',
    borderRadius: radius.sheet,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  scroll: { flexGrow: 0 },
  content: { padding: 22, gap: 8 },
  answers: { marginTop: 8, gap: 10 },
});
