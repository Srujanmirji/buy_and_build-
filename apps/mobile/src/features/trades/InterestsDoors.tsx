import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { PhotoTop } from '@/features/ui/PhotoTop';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { displayMaxScale, pageEdge, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { AccountOffers } from './InterestCards';

/** The list is on the account, so signed out it asks to sign in, over two of the people. */
export function InterestsGuest() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  return (
    <View>
      {/* iPhone insets the scroll view below the status bar already. */}
      <View
        style={[
          styles.header,
          sides,
          {
            backgroundColor: c.servicesPale,
            paddingTop: (process.env.EXPO_OS === 'ios' ? 0 : insets.top) + 20,
          },
        ]}
      >
        <Text
          style={[textStyles.pageTitle, styles.title, { color: c.ink }]}
          accessibilityRole="header"
          maxFontSizeMultiplier={displayMaxScale}
        >
          Sign in to see your interests
        </Text>
        <Text style={[textStyles.body, styles.line, { color: c.ink }]}>
          Businesses see that someone is interested, never who.
        </Text>
        <View style={styles.people}>
          <View style={styles.contractor}>
            <CutOut name="contractorCut" height={340 * scale} />
          </View>
          <View style={styles.electrician}>
            <CutOut name="electricianCut" height={340 * scale} />
          </View>
        </View>
      </View>
      <View style={sides}>
        <OverlapCard lift={40}>
          <Button label="Sign in" onPress={() => router.push('/auth?next=%2Finterests')} />
        </OverlapCard>
        <View style={styles.offers}>
          <AccountOffers />
        </View>
      </View>
    </View>
  );
}

/** Signed in, and nothing asked yet. */
export function InterestsEmpty({ hasBack }: { hasBack: boolean }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View>
      <PhotoTop
        photo={require('../../../assets/trades/contractor-interests.jpg')}
        ratio={566 / 412}
        status="Interests"
        top={
          hasBack ? (
            <RoundIconButton icon="chevronLeft" label="Back" onPress={() => router.back()} />
          ) : null
        }
      />
      <View
        style={[
          styles.empty,
          { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right },
        ]}
      >
        <Text style={[textStyles.pageTitle, { color: c.ink }]} accessibilityRole="header">
          No interests yet
        </Text>
        <Text style={[textStyles.body, styles.line, { color: c.ink }]}>
          Tap “I’m interested” on a business. They see that someone is interested, never who.
        </Text>
        <View style={styles.action}>
          <Button label="See businesses near you" onPress={() => router.navigate('/services')} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { overflow: 'hidden', paddingBottom: 40 },
  title: { maxWidth: 300 },
  line: { marginTop: 10 },
  // The two stand past the foot of the tint, which cuts them off.
  people: { height: 362 * scale, marginBottom: -40, marginHorizontal: -pageEdge },
  contractor: { position: 'absolute', right: -6 * scale, bottom: -16 * scale },
  electrician: { position: 'absolute', left: -8 * scale, bottom: -50 * scale },
  offers: { marginTop: 24 },
  empty: { paddingTop: 8 },
  action: { marginTop: 20 },
});
