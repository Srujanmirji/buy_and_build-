import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { displayMaxScale, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const APARTMENTS = require('../../../assets/home/type-apartments.jpg') as number;
const VILLA = require('../../../assets/home/type-villas.jpg') as number;
const HOUSE = require('../../../assets/pictures/kind-villa.webp') as number;

const REASONS: readonly { icon: IconName; words: string }[] = [
  { icon: 'heart', words: 'Find a home again in one tap' },
  { icon: 'bell', words: 'Hear when a new home fits your search' },
  { icon: 'home', words: 'See if a saved home is sold or paused' },
];

/** Saved, signed out: what signing in keeps, and the button that does it. Browsing needs no account. */
export function SavedGuest() {
  const c = useColors();
  const tabSpace = useTabBarSpace();

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
    >
      <Mosaic />
      <Text
        style={[textStyles.display, styles.title, { color: c.ink }]}
        accessibilityRole="header"
        maxFontSizeMultiplier={displayMaxScale}
      >
        Keep the homes you like in one place
      </Text>
      <Text style={[textStyles.body, { color: c.muted }]}>
        Sign in and your saved homes and searches follow you on every phone and on our website.
      </Text>
      <View style={styles.buttons}>
        <Button label="Sign in" onPress={() => router.push('/auth?next=%2Fsaved')} />
        <Button label="Browse homes" variant="secondary" onPress={() => router.push('/discover')} />
      </View>
      <OverlapCard>
        {REASONS.map(({ icon, words }) => (
          <View key={words} style={styles.reason}>
            <Icon name={icon} size={21} color={c.accent} />
            <Text style={[textStyles.body, styles.reasonWords, { color: c.ink }]}>{words}</Text>
          </View>
        ))}
      </OverlapCard>
    </ScrollView>
  );
}

/** Three kinds of home. Decoration: nothing here is a listing. */
function Mosaic() {
  return (
    <View
      style={styles.mosaic}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.tile}>
        <Photo source={VILLA} />
      </View>
      <View style={styles.column}>
        <View style={styles.tile}>
          <Photo source={APARTMENTS} />
        </View>
        <View style={styles.tile}>
          <Photo source={HOUSE} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: 20, paddingHorizontal: pageEdge },
  mosaic: { height: 150 * scale, flexDirection: 'row', gap: 10 },
  column: { flex: 1, gap: 10 },
  tile: { flex: 1, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  title: { marginTop: 20, marginBottom: 8 },
  buttons: { marginTop: 16, marginBottom: 4, gap: 10 },
  reason: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 12 },
  reasonWords: { flex: 1 },
});
