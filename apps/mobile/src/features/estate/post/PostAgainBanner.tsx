import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import type { PostAgainNotice } from './editFlow';

/**
 * Above a draft started by Post again: which listing the answers came from,
 * why our team took it down when it did, and that its photos are not copied.
 */
export function PostAgainBanner({ notice }: { notice: PostAgainNotice }) {
  const c = useColors();
  return (
    <View style={[styles.box, { backgroundColor: c.surface }]} accessible accessibilityRole="summary">
      <Text style={[textStyles.labelStrong, { color: c.ink }]}>You are posting {notice.listingCode} again</Text>
      <Text style={[textStyles.body, { color: c.inkSoft }]}>
        Your answers are copied. The photos stay with the old listing, so add them again.
      </Text>
      {notice.reason ? (
        <Text style={[textStyles.body, { color: c.inkSoft }]} selectable>
          Why it was taken down: {notice.reason}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.control, borderCurve: 'continuous', paddingHorizontal: 20, paddingVertical: 16, gap: 4, marginTop: 24 },
});
