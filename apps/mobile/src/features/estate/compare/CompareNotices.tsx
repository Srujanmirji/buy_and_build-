import { StyleSheet, Text, View } from 'react-native';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Picks that are no longer listed (they still count against the three), and any that could not be loaded. */
export function CompareNotices({
  gone,
  onRemove,
  failed,
  onRetry,
}: {
  gone: readonly string[];
  onRemove: (codes: readonly string[]) => void;
  failed: readonly string[];
  onRetry: () => void;
}) {
  const c = useColors();
  if (gone.length === 0 && failed.length === 0) return null;
  return (
    <View style={styles.stack}>
      {gone.length > 0 ? (
        <View style={[styles.notice, { backgroundColor: c.page }]}>
          <Text style={[textStyles.bodySmall, { color: c.ink }]} accessibilityLiveRegion="polite">
            {gone.length === 1
              ? 'A property you picked is no longer listed.'
              : `${gone.length} properties you picked are no longer listed.`}
          </Text>
          <TextLink
            label={gone.length === 1 ? 'Remove it' : 'Remove them'}
            onPress={() => onRemove(gone)}
          />
        </View>
      ) : null}
      {failed.length > 0 ? (
        <View style={[styles.notice, { backgroundColor: c.page }]}>
          <Text style={[textStyles.bodySmall, { color: c.ink }]} accessibilityRole="alert">
            Couldn’t load everything you picked.
          </Text>
          <View style={styles.links}>
            <TextLink label="Try again" onPress={onRetry} />
            <TextLink
              label={failed.length === 1 ? 'Remove it' : 'Remove them'}
              onPress={() => onRemove(failed)}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { marginTop: 12, gap: 8 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  notice: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
});
