import { router } from 'expo-router';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ColorValue,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { PICTURES } from '@/features/ui/pictures';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import type { AccountBlock } from './accountBlock';
import { BlockedNotice } from './BlockedNotice';

const LIFT = 44;
/** The top of each picket, left to right, as the board draws them. */
const PICKETS = [96, 87, 79, 73, 68, 65, 63, 62, 63, 65, 68, 73, 79, 87, 96];
const FENCE =
  PICKETS.map((top, i) => `M${20 + i * 24.4} 236V${top}l7-11 7 11V236z`).join('') +
  'M0 124h412v12H0zM0 166h412v12H0zM0 60h18v176H0zM394 60h18v176h-18z';
/** What the server still lets a blocked account do, and what it refuses (blocked-write-guard.ts). */
const CANNOT = ['Post or edit a listing', 'Ask for a phone number', 'Send an enquiry'];
const CAN = ['Browse and save homes', 'Read notifications', 'Write to support'];

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** A whole page in place of a posting form. */
export function BlockedPage({
  block,
  leading,
}: {
  block: AccountBlock;
  leading: 'back' | 'close';
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const { isScrolled, scrolling } = useScrolled();

  return (
    <View style={styles.screen}>
      <ScrollView
        {...scrolling}
        style={{ backgroundColor: c.page }}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: 32 + bottomInset }}
      >
        <View style={[styles.head, { backgroundColor: c.propertiesPale }]}>
          <Image
            source={PICTURES.houseCut ?? undefined}
            style={styles.house}
            resizeMode="contain"
          />
          <Svg width="100%" height={236} viewBox="0 0 412 236" preserveAspectRatio="xMidYMax slice">
            <Path d={FENCE} fill={c.ink} />
            <Rect
              x={160}
              y={78}
              width={92}
              height={104}
              rx={22}
              fill={c.page}
              stroke={c.ink}
              strokeWidth={6}
            />
            <G
              transform="translate(176 99) scale(2.5)"
              fill="none"
              stroke={c.ink}
              strokeWidth={1.9}
            >
              <Path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3" strokeLinejoin="round" />
            </G>
          </Svg>
          <View style={[styles.back, { top: insets.top + 8, left: pageEdge + insets.left }]}>
            <RoundIconButton
              icon={leading === 'back' ? 'chevronLeft' : 'close'}
              label={leading === 'back' ? 'Back' : 'Close'}
              onPress={goBack}
              variant="onPhoto"
            />
          </View>
        </View>
        <View
          style={[
            styles.sides,
            { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right },
          ]}
        >
          <OverlapCard lift={LIFT} padding={20}>
            <BlockedNotice block={block} isModal={leading === 'close'} />
            <View style={styles.browse}>
              <Button
                label="Keep browsing"
                variant="secondary"
                onPress={() => router.dismissTo('/')}
              />
            </View>
          </OverlapCard>
          <View style={styles.columns}>
            <List title="You can’t" icon="close" items={CANNOT} fill={c.surface} />
            <List title="You still can" icon="check" items={CAN} fill={c.propertiesPale} />
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
    </View>
  );
}

function List({
  title,
  icon,
  items,
  fill,
}: {
  title: string;
  icon: IconName;
  items: string[];
  fill: ColorValue;
}) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={[styles.list, { flexBasis: 150 * fontScale, backgroundColor: fill }]}>
      <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
        {title}
      </Text>
      {items.map((item) => (
        <View key={item} style={styles.item}>
          <Icon name={icon} size={18} color={c.ink} />
          <Text style={[textStyles.bodySmall, styles.words, { color: c.ink }]}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  head: { height: 336, justifyContent: 'flex-end', overflow: 'hidden' },
  house: { position: 'absolute', left: 0, right: 0, bottom: 64, width: '100%', height: 236 },
  back: { position: 'absolute' },
  sides: { gap: 16 },
  browse: { marginTop: 10 },
  // Side by side, and one under the other when large text leaves no room.
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  list: {
    maxWidth: '100%',
    flexGrow: 1,
    padding: 16,
    gap: 10,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  item: { flexDirection: 'row', gap: 8 },
  words: { flex: 1 },
});
