import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';

/**
 * A reload that failed while older rows are still on screen. The list keeps
 * them, so the empty-state error never shows; this says they may be out of
 * date and offers Try again.
 */
export function RefreshError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const c = useColors();
  return (
    <View style={styles.row} accessibilityRole="alert">
      <Text style={[textStyles.footnote, styles.words, { color: c.error }]}>
        Couldn’t refresh: {message} This list may be out of date.
      </Text>
      <Pressable onPress={onRetry} accessibilityRole="button" style={styles.retry}>
        <Text style={[textStyles.headline, { color: c.actionText }]}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  words: { flex: 1 },
  retry: { minHeight: minTouch, justifyContent: 'center' },
});
