import { useEffect, type ReactNode } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/features/ui/Icon';
import { InsideSheet } from '@/features/ui/insideSheet';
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
 * Android: a modal bottom sheet with a handle and 24 dp top corners.
 * The header is title · Reset · Close on both, and back or swipe closes it.
 */
export function Sheet({ isVisible, title, onClose, onReset, children, footer }: SheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // Android: the sheet moves up to sit on the keyboard, which then covers the navigation bar for it.
  const keyboard = useKeyboardInset();

  // Otherwise Android gives the page's field its keyboard back when the sheet closes, over what was just chosen.
  useEffect(() => {
    if (isVisible) Keyboard.dismiss();
  }, [isVisible]);

  const header = (
    <View style={styles.header}>
      <Text style={[textStyles.heading, styles.title, { color: c.ink }]} accessibilityRole="header">
        {title}
      </Text>
      {onReset ? (
        <Pressable onPress={onReset} accessibilityRole="button" style={({ pressed }) => [styles.reset, pressed && styles.pressed]}>
          <Text style={[textStyles.label, { color: c.inkSoft }]} numberOfLines={1}>
            {isAndroid ? 'Clear all' : 'Reset'}
          </Text>
        </Pressable>
      ) : null}
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close"
        style={({ pressed }) => [styles.close, pressed && styles.pressed]}
      >
        <Icon name="close" size={24} color={c.ink} />
      </Pressable>
    </View>
  );

  const panel = (
    <View
      style={[
        isAndroid ? styles.androidPanel : styles.iosPanel,
        { backgroundColor: c.surface, paddingBottom: keyboard > 0 ? 16 : Math.max(insets.bottom + 16, 32) },
      ]}
    >
      {isAndroid ? <View style={[styles.handle, { backgroundColor: c.muted }]} /> : null}
      {header}
      <InsideSheet.Provider value>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </InsideSheet.Provider>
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
          style={[StyleSheet.absoluteFill, { backgroundColor: c.sheetScrim }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        {panel}
      </View>
    </Modal>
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
  handle: { alignSelf: 'center', width: 32, height: 4, borderRadius: radius.pill, marginTop: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingTop: 4 },
  // Takes what the buttons leave: a long title wraps instead of squeezing them.
  title: { flex: 1 },
  reset: { flexShrink: 0, minHeight: minTouch, minWidth: minTouch, alignItems: 'center', justifyContent: 'center' },
  // Pulled out so the cross, not its box, lines up with the margin.
  close: { width: minTouch, height: minTouch, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, gap: 16 },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
});
