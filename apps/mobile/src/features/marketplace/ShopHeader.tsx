import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { displayMaxScale, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { breaksAWord } from './productWords';
import { ShopBags, ShopFront } from './ShopArt';

/** How far the card comes up over the tint. */
const LIFT = 46;
/** The tint under a shop's words: what `ScreenHeader` leaves on any tint, plus the room for the card. */
const OVERLAP = 70;
const TINT_UNDER_WORDS = 24 + OVERLAP;

interface ShopHeaderProps {
  name: string;
  total: number;
  pincode: string;
  onEnquire: () => void;
}

/**
 * The seller's name on the materials tint, and Enquire on a card over its foot.
 * With nothing listed, the drawn shop front stands under the name and the count
 * moves to the card.
 *
 * No "Verified seller" badge: the shop's answer does not say whether it is.
 */
export function ShopHeader({ name, total, pincode, onEnquire }: ShopHeaderProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const count = `${total} ${total === 1 ? 'product' : 'products'} for ${pincode}`;
  const isBare = total === 0;

  return (
    <View>
      {/* The header pads itself for the sides, so it runs past the list's margin. */}
      <View style={styles.bleed}>
        {isBare ? (
          <ScreenHeader leading="back" tone="materials" title={name} overlap={20}>
            <View style={styles.front}>
              <ShopFront />
            </View>
          </ScreenHeader>
        ) : (
          <ScreenHeader leading="back" tone="materials" overlap={OVERLAP}>
            <ShopName name={name} count={count} />
          </ScreenHeader>
        )}
      </View>
      <View style={{ marginLeft: insets.left, marginRight: insets.right }}>
        <OverlapCard lift={LIFT}>
          {isBare ? <Text style={[textStyles.bodySmall, styles.count, { color: c.ink }]}>{count}</Text> : null}
          <Button label="Enquire with this shop" onPress={onEnquire} />
        </OverlapCard>
      </View>
    </View>
  );
}

/**
 * The name and count in their own narrow column, the bags standing on the foot
 * of the tint beside them however many lines the name takes. A name with a word
 * too long for that column takes the whole width, and the bags are left out.
 */
function ShopName({ name, count }: { name: string; count: string }) {
  const c = useColors();
  const [isWide, setWide] = useState(false);
  return (
    <View>
      {/* First, so the words are drawn over them. */}
      {isWide ? null : (
        <View style={styles.bags}>
          <ShopBags />
        </View>
      )}
      <View style={!isWide && styles.column}>
        <Text
          style={[textStyles.pageTitle, { color: c.ink }]}
          accessibilityRole="header"
          maxFontSizeMultiplier={displayMaxScale}
          onTextLayout={({ nativeEvent }) => {
            if (breaksAWord(nativeEvent.lines.map((line) => line.text))) setWide(true);
          }}
        >
          {name}
        </Text>
        <Text style={[textStyles.body, styles.subtitle, { color: c.ink }]}>{count}</Text>
      </View>
    </View>
  );
}

/** Nothing for this pincode: say so, and where to go instead. */
export function NothingListed({ pincode, onChangePincode }: { pincode: string; onChangePincode: () => void }) {
  const c = useColors();
  return (
    <View style={styles.nothing}>
      <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
        Nothing here yet
      </Text>
      <Text style={[textStyles.body, styles.message, { color: c.ink }]}>
        This seller has nothing listed for your pincode yet.
      </Text>
      <View style={[styles.rows, { borderColor: c.line }]}>
        <DisclosureRow title="Your pincode" value={pincode} onPress={onChangePincode} />
        <View style={[styles.rule, { backgroundColor: c.line }]} />
        <DisclosureRow title="See all materials" onPress={() => router.dismissTo('/materials')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -pageEdge },
  // Below the name, with the headroom the drawing leaves.
  front: { alignItems: 'center', marginTop: 12 * scale },
  // 190 of the 372 between the margins, as drawn.
  column: { width: '51%' },
  // 10 above the tint's foot and 22 in from the side.
  bags: { position: 'absolute', right: 4 - pageEdge, bottom: 10 - TINT_UNDER_WORDS, pointerEvents: 'none' },
  subtitle: { marginTop: 6 },
  count: { textAlign: 'right', marginBottom: 12 },
  nothing: { marginTop: 36 },
  message: { marginTop: 8 },
  rows: { marginTop: 20, paddingHorizontal: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  rule: { height: 1 },
});
