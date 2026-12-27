import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { HousePanel } from '@/features/ui/HousePanel';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { displayMaxScale, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { IconRow, RowsCard } from './IconRow';
import { FIRST_TRADES } from './tradeLayout';
import { NearYou } from './NearYou';
import { TradeTiles } from './TradeTiles';

const openTrade = (trade: string) =>
  router.push({ pathname: '/trades/[trade]', params: { trade } });

/** The list is on the account, so signed out it asks to sign in, under two of the people. */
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
            backgroundColor: c.tint,
            paddingTop: (process.env.EXPO_OS === 'ios' ? 0 : insets.top) + 16,
          },
        ]}
      >
        <Text style={[textStyles.label, { color: c.ink }]}>Interests</Text>
        <Text
          style={[textStyles.display, styles.title, { color: c.ink }]}
          accessibilityRole="header"
          maxFontSizeMultiplier={displayMaxScale}
        >
          Sign in to see your interests
        </Text>
        <Text style={[textStyles.body, styles.line, { color: c.ink }]}>
          Businesses see that someone is interested, never who.
        </Text>
        <View style={styles.people}>
          <CutOut name="electricianCut" height={PEOPLE * scale} />
          <CutOut name="contractorCut" height={PEOPLE * scale} />
        </View>
      </View>
      <View style={[styles.page, sides]}>
        <OverlapCard>
          <View style={styles.signIn}>
            <Button label="Sign in" onPress={() => router.push('/auth?next=%2Finterests')} />
            <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>
              We send a code to your phone. No password.
            </Text>
          </View>
        </OverlapCard>
        <View style={styles.group}>
          <SectionTitle title="With an account you can" />
          <RowsCard>
            <IconRow
              icon="message"
              title="Say you are interested"
              subtitle="Without giving your number"
            />
            <IconRow
              icon="heart"
              title="Keep every business you picked"
              subtitle="In one list, on any phone"
            />
          </RowsCard>
        </View>
        <View style={styles.looking}>
          <Text style={[textStyles.body, { color: c.muted }]}>Just looking?</Text>
          <TextLink label="See services" isAtEnd onPress={() => router.navigate('/services')} />
        </View>
      </View>
    </View>
  );
}

/** Signed in, and nothing asked yet. */
export function InterestsEmpty({ hasBack }: { hasBack: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View>
      <ScreenHeader
        leading={hasBack ? 'back' : undefined}
        title="Interests"
        right={
          <HeaderButton
            icon="search"
            label="Search services"
            onPress={() => router.push('/services/search')}
          />
        }
      />
      <View style={styles.panel}>
        <HousePanel
          icon="message"
          title="No interests yet"
          message="Tap “I’m interested” on a business. They see that someone is interested, never who."
        >
          <Button label="Find a business" onPress={() => router.navigate('/services')} />
        </HousePanel>
      </View>
      <View
        style={[
          styles.group,
          { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right },
        ]}
      >
        <SectionTitle
          title="Start with a trade"
          action={{ onPress: () => router.push('/trades'), accessibilityLabel: 'See all trades' }}
        />
        <TradeTiles trades={FIRST_TRADES} onOpen={openTrade} />
        <View style={styles.near}>
          <NearYou count={1} />
        </View>
      </View>
    </View>
  );
}

const PEOPLE = 220;
const styles = StyleSheet.create({
  header: {
    overflow: 'hidden',
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
    borderCurve: 'continuous',
  },
  title: { marginTop: 8 },
  line: { marginTop: 8 },
  people: { marginTop: 12, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end' },
  page: { gap: 20 },
  signIn: { gap: 8 },
  centre: { textAlign: 'center' },
  // With the panel's own space, in line with the page's edge.
  panel: { paddingHorizontal: 8 },
  group: { gap: 12 },
  near: { marginTop: 8 },
  looking: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
