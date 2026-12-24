import { router } from 'expo-router';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { PeakedPhotoTab } from '@/features/ui/PeakedPhotoTab';
import { PlainBag } from '@/features/ui/PlainBag';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { isOffline } from '@/lib/network';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { BounceTint, useGroundTop } from './ProductHero';
import { Awning } from './ShopArt';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/materials'));
const HIDDEN = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

/** Height over width of the picture, status bar included, as drawn 412 wide. */
const PICTURE_RATIO = 516 / 412;
/** The white body's lip over the picture's foot, and how far the "Seller" house dips into it. */
const LIP = 40;
const DIP = 14;
/** Bags in each column of the stack. */
const STACKS = [2, 3, 2];
const SLATS = Array.from({ length: 40 }, (_, index) => index);

interface ShopAskProps {
  title: string;
  message: string;
  action: { label: string; icon?: IconName; onPress: () => void };
}

/** A shop that cannot be shown yet: a stack of bags, "Seller", why, and the one thing to do. */
export function ShopAsk({ title, message, action }: ShopAskProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { marginTop } = useGroundTop();

  return (
    <View>
      <View style={[styles.picture, { marginTop, height: width * PICTURE_RATIO, backgroundColor: c.raised }]}>
        <View style={styles.stacks} {...HIDDEN}>
          {STACKS.map((count, column) => (
            <View key={column} style={styles.stack}>
              {Array.from({ length: count }, (_, bag) => (
                <PlainBag key={bag} width={124 * scale} />
              ))}
            </View>
          ))}
        </View>
        <View style={[styles.back, styles.over, { top: insets.top + 8 }]}>
          <RoundIconButton icon="chevronLeft" label="Back" onPress={goBack} />
        </View>
        {/* The white body laps up over the picture, and the house stands on its edge. */}
        <View style={[styles.lip, { backgroundColor: c.page }]} />
        <View style={[styles.tab, { left: insets.left }]}>
          <PeakedPhotoTab label="Seller" dip={DIP} />
        </View>
      </View>
      <View style={[styles.words, { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }]}>
        <Text style={[textStyles.pageTitle, { color: c.ink }]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={[textStyles.body, styles.message, { color: c.ink }]}>{message}</Text>
        <View style={styles.action}>
          <Button label={action.label} icon={action.icon} onPress={action.onPress} />
        </View>
      </View>
    </View>
  );
}

/** The shop could not be loaded: its shutter down, the reason on a card, and Try again. */
export function ShopError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const { marginTop, inset } = useGroundTop();
  const k = width / 412;
  const isUnsent = isOffline(error);

  return (
    <View style={[styles.street, { marginTop, paddingTop: inset + 8, backgroundColor: c.materialsPale }]}>
      <BounceTint />
      {/* In line with the shop's wall here. */}
      <View style={[styles.back, { paddingHorizontal: pageEdge }]}>
        <RoundIconButton icon="chevronLeft" label="Back" onPress={goBack} />
      </View>
      <View style={[styles.shop, { marginHorizontal: 20 * k, backgroundColor: c.page }]}>
        <Shutter k={k} />
        <View style={[styles.awning, { left: -12 * k }]}>
          <Awning width={396 * k} />
        </View>
        <View style={[styles.card, { marginHorizontal: 30 * k, backgroundColor: c.page }]}>
          <View style={[styles.icon, { backgroundColor: c.materials }]}>
            <Icon name={isUnsent ? 'offline' : 'refresh'} size={32} color={c.ink} />
          </View>
          <View style={styles.reason} accessible accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Text style={[textStyles.title, styles.centre, { color: c.ink }]} accessibilityRole="header">
              {isUnsent ? 'You seem to be offline' : 'Couldn’t load this seller'}
            </Text>
            <Text style={[textStyles.body, styles.centre, { color: c.ink }]}>
              {isUnsent ? 'Check your connection and try again.' : error.message}
            </Text>
          </View>
          <View style={styles.retry}>
            <Button label="Try again" onPress={onRetry} />
          </View>
        </View>
      </View>
      <View style={[styles.road, { borderTopColor: c.ink, backgroundColor: c.page }]} />
    </View>
  );
}

/** Behind the card: the shutter's slats, and the bags showing under it. */
function Shutter({ k }: { k: number }) {
  const c = useColors();
  return (
    <View style={[styles.inside, { backgroundColor: c.materialsPale }]} {...HIDDEN}>
      <View style={[styles.shutter, { backgroundColor: c.line, borderBottomColor: c.ink }]}>
        {SLATS.map((slat) => (
          <View key={slat} style={[styles.slat, { backgroundColor: c.muted }]} />
        ))}
      </View>
      <View style={styles.goods}>
        <PlainBag width={144 * k} />
        <View style={[styles.front, { marginHorizontal: -28 * k }]}>
          <PlainBag width={172 * k} />
        </View>
        <PlainBag width={144 * k} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  picture: { overflow: 'hidden' },
  stacks: { position: 'absolute', left: 0, right: 0, bottom: LIP - 12, flexDirection: 'row', justifyContent: 'center', gap: 8 },
  stack: { justifyContent: 'flex-end' },
  back: { flexDirection: 'row', paddingHorizontal: 16 },
  over: { position: 'absolute', left: 0 },
  lip: { position: 'absolute', left: 0, right: 0, bottom: -1, height: LIP, borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  tab: { position: 'absolute', right: 0, bottom: LIP - DIP - 1, height: 0 },
  words: { paddingTop: 14, paddingBottom: 32 },
  message: { marginTop: 10 },
  action: { marginTop: 26 },
  street: { flexGrow: 1 },
  // Below the card: the shutter's foot and the bags, as drawn.
  shop: { marginTop: 24, paddingTop: 102, paddingBottom: 246 },
  inside: { position: 'absolute', left: 16, right: 16, top: 40, bottom: 0, overflow: 'hidden' },
  shutter: { flex: 1, overflow: 'hidden', borderBottomWidth: 10 },
  slat: { height: 1.5, marginTop: 16.5, opacity: 0.45 },
  goods: { height: 212, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', overflow: 'hidden' },
  front: { zIndex: 1 },
  awning: { position: 'absolute', top: -8, pointerEvents: 'none' },
  card: {
    minHeight: 358,
    alignItems: 'center',
    paddingTop: 24,
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  icon: { width: 64, height: 64, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  reason: { marginTop: 18, gap: 10, alignItems: 'center' },
  centre: { textAlign: 'center' },
  retry: { alignSelf: 'stretch', marginTop: 'auto', paddingTop: 16 },
  road: { flexGrow: 1, minHeight: 64, borderTopWidth: 4 },
});
