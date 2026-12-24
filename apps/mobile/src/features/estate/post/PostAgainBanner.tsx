import { StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import type { PostAgainNotice } from './editFlow';

/**
 * The first card of a draft started by Post again: which listing the answers
 * came from, that its photos are not copied, and why our team took it down when
 * it did.
 */
export function PostAgainBanner({ notice }: { notice: PostAgainNotice }) {
  const c = useColors();
  return (
    <View style={styles.box} accessible accessibilityRole="summary">
      <Text style={[textStyles.titleSmall, { color: c.ink }]}>You are posting {notice.listingCode} again</Text>
      <View style={styles.lines}>
        <Line icon="check">Your answers are copied.</Line>
        <Line icon="camera">The photos stay with the old listing, so add them again.</Line>
      </View>
      {notice.reason ? (
        <View style={[styles.reason, { backgroundColor: c.propertiesPale }]}>
          <Text style={[textStyles.noteStrong, { color: c.ink }]}>Why it was taken down</Text>
          <Text style={[textStyles.body, { color: c.ink }]} selectable>
            {notice.reason}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Line({ icon, children }: { icon: IconName; children: string }) {
  const c = useColors();
  return (
    <View style={styles.line}>
      <View style={[styles.plate, { backgroundColor: c.propertiesPale }]}>
        <Icon name={icon} size={22} color={c.ink} />
      </View>
      <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: 2 },
  lines: { gap: 12, marginTop: 14, marginBottom: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  plate: { width: 44, height: 44, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  reason: { marginTop: 14, paddingVertical: 12, paddingHorizontal: 14, gap: 2, borderRadius: radius.control, borderCurve: 'continuous' },
});
