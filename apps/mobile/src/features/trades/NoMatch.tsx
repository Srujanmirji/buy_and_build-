import { router } from 'expo-router';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { PhotoTile } from '@/features/ui/PhotoTile';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { displayMaxScale, pageEdge, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { PincodeForm } from './PincodeForm';
import { tradePlural } from './providerDisplay';
import { otherTrades } from './tradeLayout';
import { tradeCrop, tradeCut, tradeIcon, tradePicture } from './tradePhotos';
import type { DirectoryArea } from './useDirectoryArea';
import { useTitleFits } from './useTitleFits';

/** The tall contractor tile has its own drawn picture. */
const CONTRACTOR_ON_SITE: number = require('../../../assets/trades/contractor-page.jpg');
/** How far the card reaches up over the header. */
const LIFT = 72;
/** Extra tint under the words, so the person stands in full. */
const TALL_OVERLAP = 150;
/** The title's column beside the person: a little over the drawn 200, as 34 type is wider. */
const TITLE_COLUMN = 216 * scale;
/** The person runs off the right of the screen, as drawn. */
const OFF_SCREEN = 34 * scale;
/** The header's own foot, below what `overlap` adds. */
const HEADER_FOOT = 24;

/** "No architects listed in Dharwad district yet", on the tint, with the person where the trade has one. */
export function NoMatchHeader({ title, trade }: { title: string; trade: string }) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const titleStyle = textStyles.pageTitle;
  const { fits, probe } = useTitleFits(title, TITLE_COLUMN, titleStyle, displayMaxScale);
  // A long district name, or enlarged text, takes the whole width.
  const cut = fits && fontScale <= 1.05 ? tradeCut(trade) : null;
  const overlap = cut ? TALL_OVERLAP : LIFT;

  return (
    <>
      {probe}
      <ScreenHeader
        leading="back"
        onLeading={() => (router.canGoBack() ? router.back() : router.replace('/services'))}
        tone="services"
        overlap={overlap}
      >
        <Text
          style={[titleStyle, { color: c.ink }, cut !== null && { width: TITLE_COLUMN }]}
          accessibilityRole="header"
          maxFontSizeMultiplier={displayMaxScale}
        >
          {title}
        </Text>
        {cut ? (
          <View
            style={[
              styles.art,
              { bottom: -(HEADER_FOOT + overlap), right: -(pageEdge + OFF_SCREEN) },
            ]}
          >
            <CutOut name={cut} height={318 * scale} />
          </View>
        ) : null}
      </ScreenHeader>
    </>
  );
}

interface NoMatchBodyProps {
  trade: string;
  area: DirectoryArea;
  onPick: (trade: string) => void;
  /** Search's way out of the words or trade that found nothing. */
  onClear?: () => void;
  /** How far the card reaches up over the header; left out under a trade's tinted header. */
  lift?: number;
}

/** The ways on from an empty trade: every area, another pincode, another trade. */
export function NoMatchBody({ trade, area, onPick, onClear, lift = LIFT }: NoMatchBodyProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [tall, ...short] = otherTrades(trade);
  const tile = (each: string, ratio: number, photo = tradePicture(each)) => (
    <PhotoTile
      photo={photo}
      crop={tradeCrop(photo)}
      label={tradePlural(each)}
      icon={tradeIcon(each)}
      tone="services"
      ratio={ratio}
      onPress={() => onPick(each)}
    />
  );

  return (
    <View style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>
      <OverlapCard lift={lift}>
        <View style={styles.card}>
          <Text style={[textStyles.body, { color: c.ink }]}>
            New businesses appear here as soon as they are listed.
          </Text>
          {area.city !== null ? (
            <Button label="Show all areas" onPress={() => area.setAll(true)} />
          ) : null}
          {onClear ? <Button label="Clear search" variant="secondary" onPress={onClear} /> : null}
          <PincodeForm area={area} hasAllLink={area.city === null} />
        </View>
      </OverlapCard>
      <View style={styles.other}>
        <SectionTitle title="Pick another trade" />
        <View style={styles.tiles}>
          <View style={styles.column}>
            {tall
              ? tile(tall, 244 / 180, tall === 'contractors' ? CONTRACTOR_ON_SITE : undefined)
              : null}
          </View>
          <View style={styles.column}>
            {short.map((each) => (
              <View key={each}>{tile(each, 116 / 180)}</View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  art: { position: 'absolute', pointerEvents: 'none' },
  card: { gap: 14 },
  other: { marginTop: 32 },
  tiles: { marginTop: 12, flexDirection: 'row', gap: 12 },
  column: { flex: 1, gap: 12 },
});
