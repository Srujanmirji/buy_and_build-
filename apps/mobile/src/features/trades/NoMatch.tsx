import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, radius, scale, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { PersonBanner } from './PersonBanner';
import { PincodeForm } from './PincodeForm';
import { tradePlural } from './providerDisplay';
import { otherTrades } from './tradeLayout';
import { tradeCrop, tradeCut, tradeIcon, tradePicture } from './tradePhotos';
import type { DirectoryArea } from './useDirectoryArea';

interface NoMatchProps {
  /** "No architects listed in Dharwad district yet". */
  title: string;
  trade: string;
  area: DirectoryArea;
  onPick: (trade: string) => void;
  /** Search's way out of the words or trade that found nothing. */
  onClear?: () => void;
}

/** Nobody of this trade here, and the ways on: every area, another pincode, another trade. */
export function NoMatch({ title, trade, area, onPick, onClear }: NoMatchProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // Large text: the other trades are a plain column. A wrapping row cannot be trusted to break at 100%.
  const { fontScale } = useWindowDimensions();
  return (
    <View style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>
      <PersonBanner
        title={title}
        message="New businesses appear here as soon as they are listed."
        cut={tradeCut(trade)}
      />
      <OverlapCard>
        <View style={styles.card}>
          <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
            Look a little further
          </Text>
          {area.city !== null ? (
            <Button label="Show all areas" onPress={() => area.setAll(true)} />
          ) : null}
          {onClear ? <Button label="Clear search" variant="secondary" onPress={onClear} /> : null}
          <PincodeForm area={area} hasAllLink={area.city === null} />
        </View>
      </OverlapCard>
      <View style={styles.other}>
        <SectionTitle title="They can help too" />
        <View style={[styles.grid, fontScale >= stackFromScale && styles.column]}>
          {otherTrades(trade).map((each) => (
            <TradeCard key={each} trade={each} onPress={() => onPick(each)} />
          ))}
        </View>
      </View>
    </View>
  );
}

/** Another trade as a white card: its picture, and its name under it. */
function TradeCard({ trade, onPress }: { trade: string; onPress: () => void }) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const photo = tradePicture(trade);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={tradePlural(trade)}
      style={({ pressed }) => [
        styles.trade,
        fontScale < stackFromScale && styles.half,
        { backgroundColor: c.page },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.photo}>
        <Photo
          source={photo}
          crop={tradeCrop(photo)}
          fallbackIcon={tradeIcon(trade)}
          iconSize={44}
          emptyColor={c.tint}
        />
      </View>
      <Text style={[textStyles.rowTitle, styles.name, { color: c.ink }]}>{tradePlural(trade)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  other: { marginTop: 20, gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  column: { flexDirection: 'column', flexWrap: 'nowrap' },
  half: { flexBasis: '46%' },
  trade: { flexGrow: 1, padding: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  photo: {
    height: 112 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  name: { paddingHorizontal: 4, paddingVertical: 8 },
  pressed: { opacity: 0.75 },
});
