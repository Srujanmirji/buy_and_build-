import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { minTouch, radius, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface UndoBarProps {
  /** What just happened: "Vidyanagar search deleted". */
  message: string;
  actionLabel?: string;
  onAction: () => void;
  /** Adds a close button. */
  onDismiss?: () => void;
}

/**
 * Says what was just done and offers to take it back. It is read out when it
 * appears and has no timer: it stays until used, closed or replaced. The screen
 * decides where it sits.
 */
export function UndoBar({ message, actionLabel = 'Undo', onAction, onDismiss }: UndoBarProps) {
  const c = useColors();

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
  }, [message]);

  return (
    <View style={[styles.bar, { backgroundColor: c.ink }]}>
      <Text style={[textStyles.bodySmall, styles.message, { color: c.onInk }]}>{message}</Text>
      <Pressable
        onPress={onAction}
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        style={({ pressed }) => [
          styles.action,
          { backgroundColor: c.page },
          pressed && styles.pressed,
        ]}
      >
        <Text style={[textStyles.button, { color: c.ink }]}>{actionLabel}</Text>
      </Pressable>
      {onDismiss ? (
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          style={({ pressed }) => [styles.dismiss, pressed && styles.pressed]}
        >
          <Icon name="close" size={20} color={c.onInk} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    paddingLeft: 16,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    boxShadow: shadows.card,
  },
  message: { flex: 1 },
  action: {
    minHeight: minTouch,
    minWidth: minTouch,
    paddingHorizontal: 14,
    borderRadius: radius.segment,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismiss: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
});
