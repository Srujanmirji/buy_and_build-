import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Button } from '@/features/ui/Button';
import { isOffline } from '@/lib/network';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const ART_HEIGHT = 230;
/** The unbuilt street, from the board's own paths. */
const WALLS = 'M36 230V118L122 62L208 118V230M208 230V92H330V230';
const OPENINGS =
  'M104 230V176H140V230M62 140H90V166H62ZM154 140H182V166H154ZM232 118H256V142H232ZM282 118H306V142H282ZM232 162H256V186H232ZM282 162H306V186H282Z';

interface SearchErrorProps {
  error: unknown;
  /** "Couldn’t load homes for sale". */
  title: string;
  /** What the search is still narrowed by, shown so nobody thinks it was lost. */
  kept: readonly string[];
  onRetry: () => void;
}

/** The results did not load: a house still in dashes, what was kept, and Try again. */
export function SearchError({ error, title, kept, onRetry }: SearchErrorProps) {
  const c = useColors();
  const line = { stroke: c.ink, strokeWidth: 3, strokeDasharray: '10 9', strokeLinejoin: 'round' } as const;

  return (
    <View style={[styles.panel, { backgroundColor: c.propertiesPale }]}>
      <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width="100%" height={ART_HEIGHT} viewBox="0 0 372 230" preserveAspectRatio="xMidYMin meet">
          <Path d={WALLS} fill={c.propertiesStep1} {...line} />
          <Path d={OPENINGS} fill={c.properties} {...line} />
        </Svg>
      </View>
      <View style={[styles.card, { backgroundColor: c.page }]}>
        <View accessible accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Text style={[textStyles.title, { color: c.ink }]}>
            {isOffline(error) ? 'You seem to be offline' : title}
          </Text>
          <Text style={[textStyles.body, styles.message, { color: c.ink }]}>
            Your filters are kept. Check your connection, then try again.
          </Text>
        </View>
        {kept.length > 0 ? (
          <View style={styles.chips} accessibilityLabel="Filters kept">
            {kept.map((label) => (
              <View key={label} style={[styles.chip, { backgroundColor: c.ink }]}>
                <Text style={[textStyles.labelSmall, { color: c.onInk }]}>{label}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.action}>
          <Button label="Try again" onPress={onRetry} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { minHeight: 470, justifyContent: 'flex-end', borderRadius: 24, borderCurve: 'continuous', overflow: 'hidden' },
  art: { position: 'absolute', top: 0, left: 0, right: 0 },
  card: { marginTop: 170, marginHorizontal: 12, marginBottom: 12, paddingTop: 22, paddingHorizontal: 20, paddingBottom: 20, borderRadius: radius.card, borderCurve: 'continuous' },
  message: { marginTop: 8 },
  chips: { marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.segment, borderCurve: 'continuous' },
  action: { marginTop: 18 },
});
