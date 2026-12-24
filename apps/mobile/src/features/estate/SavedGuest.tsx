import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, radius, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const APARTMENTS = require('../../../assets/home/type-apartments.jpg') as number;
const VILLA = require('../../../assets/home/type-villas.jpg') as number;
const HOUSE = require('../../../assets/pictures/kind-villa.webp') as number;

/** The drawn header ends 70 under the photos, and the card reaches 104 back up over it. */
const OVERLAP = 46;
const LIFT = 104;

/** Saved, signed out: what signing in keeps, and the one button that does it. */
export function SavedGuest() {
  const c = useColors();
  const tabSpace = useTabBarSpace();
  const { isScrolled, scrolling } = useScrolled();
  const { fontScale } = useWindowDimensions();
  // Broken where the board breaks it. With larger text the forced break would strand a word, so it wraps itself.
  const title = fontScale > 1 ? 'Sign in to see what you saved' : 'Sign in to see what\nyou saved';

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView
        {...scrolling}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
      >
        <ScreenHeader tone="properties" title={title} top={12} overlap={OVERLAP}>
          <Mosaic />
        </ScreenHeader>
        <View style={styles.edges}>
          <OverlapCard lift={LIFT}>
            <View style={styles.words}>
              <Text style={[textStyles.body, { color: c.ink }]}>
                Saved homes and searches live on your account, so they are the same here and on the website.
              </Text>
              <View style={styles.button}>
                <Button label="Sign in" onPress={() => router.push('/auth?next=%2Fsaved')} />
              </View>
            </View>
          </OverlapCard>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
    </View>
  );
}

/** Three kinds of home with a heart over where they meet. Decoration: nothing here is a listing. */
function Mosaic() {
  const c = useColors();
  return (
    <View style={styles.mosaic} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.tile, styles.tall]}>
        <Photo source={APARTMENTS} />
      </View>
      <View style={styles.column}>
        <View style={[styles.tile, styles.upper]}>
          <Photo source={VILLA} />
        </View>
        <View style={[styles.tile, styles.lower]}>
          <Photo source={HOUSE} />
        </View>
      </View>
      <View style={[styles.heart, { backgroundColor: c.page }]}>
        <Icon name="heartFilled" size={44} color={c.ink} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  edges: { paddingHorizontal: pageEdge },
  // The card pads 16; this one is drawn with 18.
  words: { margin: 2 },
  button: { marginTop: 16 },
  mosaic: { flexDirection: 'row', gap: 10, aspectRatio: 372 / 430, marginTop: 4 },
  tile: { borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  tall: { flex: 1.25 },
  column: { flex: 1, gap: 10 },
  upper: { flex: 1 },
  lower: { flex: 1.3 },
  heart: {
    position: 'absolute',
    left: '42%',
    top: '31%',
    width: 84,
    height: 84,
    borderRadius: radius.sheet,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: shadows.card,
  },
});
