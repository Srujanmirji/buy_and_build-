import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRetry } from '@/features/ui/useRetry';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';

/**
 * A reload that failed while older rows are still on screen. The list keeps
 * them, so the empty-state error never shows; this says they may be out of
 * date and offers Try again.
 */
export function RefreshError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const c = useColors();
  const { isRetrying, retry } = useRetry();
  return (
    <View style={[styles.row, { backgroundColor: c.dangerPale }]} accessibilityRole="alert">
      <Text style={[textStyles.note, styles.words, { color: c.danger }]}>
        Couldn’t refresh: {message} This list may be out of date.
      </Text>
      <Pressable
        onPress={() => retry(onRetry)}
        disabled={isRetrying}
        accessibilityRole="button"
        accessibilityState={{ disabled: isRetrying, busy: isRetrying }}
        style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
      >
        <Text style={[textStyles.label, { color: c.ink }]}>
          {isRetrying ? 'Trying…' : 'Try again'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  words: { flex: 1 },
  retry: { minHeight: minTouch, justifyContent: 'center' },
  pressed: { opacity: 0.75 },
});
