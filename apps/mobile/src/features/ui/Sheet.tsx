import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

export interface SheetProps {
  isVisible: boolean;
  title: string;
  onClose: () => void;
  /** iPhone shows it as "Reset" on the left; Android as "Clear all". */
  onReset?: () => void;
  children: ReactNode;
  /** A pinned main action under the content ("Show 24 homes"). */
  footer?: ReactNode;
}

const isAndroid = process.env.EXPO_OS === 'android';

/**
 * A sheet over the current screen (filters, contact owner, a lead).
 *
 * iPhone: the system page sheet, so iOS draws the grabber, the corners and the
 * swipe to dismiss; no blur of our own (DESIGN-AUDIT.md, Liquid Glass).
 * Android: a modal bottom sheet with a drag handle and 28 dp top corners.
 * The header is Reset · title · Close on both, and back or swipe closes it.
 */
export function Sheet({ isVisible, title, onClose, onReset, children, footer }: SheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // Android: the sheet moves up to sit on the keyboard, which then covers the navigation bar for it.
  const keyboard = useKeyboardInset();

  const header = (
    <View style={styles.header}>
      <View style={styles.side}>
        {onReset ? (
          <HeaderButton label={isAndroid ? 'Clear all' : 'Reset'} onPress={onReset} color={c.actionText} />
        ) : null}
      </View>
      <Text style={[textStyles.headline, styles.title, { color: c.ink }]} accessibilityRole="header">
        {title}
      </Text>
      <View style={[styles.side, styles.end]}>
        <HeaderButton label="Close" onPress={onClose} color={c.actionText} />
      </View>
    </View>
  );

  const panel = (
    <View
      style={[
        isAndroid ? styles.androidPanel : styles.iosPanel,
        { backgroundColor: c.surface, paddingBottom: keyboard > 0 ? 16 : Math.max(insets.bottom, 16) },
      ]}
    >
      {isAndroid ? <View style={[styles.handle, { backgroundColor: c.control }]} /> : null}
      {header}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );

  if (!isAndroid) {
    return (
      <Modal visible={isVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
        {panel}
      </Modal>
    );
  }

  return (
    <Modal visible={isVisible} animationType="slide" transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={[styles.androidRoot, { paddingBottom: keyboard }]}>
        {/* The dimmed page above the sheet: tapping it closes, as in Material. */}
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        {panel}
      </View>
    </Modal>
  );
}

function HeaderButton({ label, onPress, color }: { label: string; onPress: () => void; color: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.headerButton} hitSlop={8}>
      <Text style={[textStyles.headline, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  iosPanel: { flex: 1 },
  androidRoot: { flex: 1, justifyContent: 'flex-end' },
  androidPanel: {
    maxHeight: '90%',
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  handle: { alignSelf: 'center', width: 32, height: 4, borderRadius: 2, marginTop: 16 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingTop: 8 },
  // As wide as its button and never narrower: a long title wraps instead of squeezing Close.
  side: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto', minWidth: minTouch + 16, flexDirection: 'row' },
  end: { justifyContent: 'flex-end' },
  title: { flexShrink: 1, textAlign: 'center' },
  headerButton: { minHeight: minTouch, minWidth: minTouch, justifyContent: 'center', paddingHorizontal: 8 },
  content: { padding: 16, gap: 16 },
  footer: { paddingHorizontal: 16, paddingTop: 8 },
});
