import { router } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useCanApply } from '@/features/professional/useCanApply';
import { Button } from '@/features/ui/Button';
import { PICTURES } from '@/features/ui/pictures';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { pageEdge, radius, shadows, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { INELIGIBLE_STEPS } from './requirementState';
import { BackLabel } from './RequirementsPage';

/** How far the two ways in reach up over the header. */
const LIFT = 238;
/** Drawn 12 under "To answer buyers"; the header keeps 24. */
const CARDS_UP = LIFT + 12;

const CARD_GAP = 12;

/** Each card's cut-out: its width against the card's, its own shape, and where it stands. */
const CONTRACTOR = { share: 1.22, shape: 589 / 760, left: '-13%', bottom: -40 } as const;
const HOUSE = { share: 1.36, shape: 900 / 499, left: 6, bottom: 26 } as const;

/** The board for someone it is not open to yet: what it takes, and the two things they can do now. */
export function LockedBoard() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const [approved, listed] = INELIGIBLE_STEPS;
  const canApply = useCanApply();

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 32 + bottomInset }}
      >
        <ScreenHeader
          tone="properties"
          leading="back"
          right={<BackLabel words="Buyer requirements" />}
          title="Not open to you yet"
          subtitle="Requirements are for agents, builders and owners with a listing our team has checked."
          overlap={LIFT}
        >
          <Text
            style={[textStyles.heading, styles.lead, { color: c.ink }]}
            accessibilityRole="header"
          >
            To answer buyers
          </Text>
        </ScreenHeader>
        <View style={styles.cards}>
          <Way words={approved} picture={PICTURES.contractorCut} place={CONTRACTOR} />
          <View style={styles.between}>
            <View style={[styles.or, { backgroundColor: c.ink }]}>
              <Text style={[textStyles.rowTitle, { color: c.onInk }]}>or</Text>
            </View>
          </View>
          <Way words={listed} picture={PICTURES.houseCut} place={HOUSE} />
        </View>
        <View style={styles.actions}>
          <Text style={[textStyles.body, styles.then, { color: c.ink }]}>Then this opens up.</Text>
          <Button label="Post a property" onPress={() => router.push('/sell/property')} />
          {canApply ? (
            <Button
              label="Become an agent or builder"
              variant="secondary"
              onPress={() => router.push('/become-pro')}
            />
          ) : null}
          <Button
            label="Post what you are looking for"
            variant="secondary"
            onPress={() => router.push('/requirements/form')}
          />
          {/* Answers already given stay open to someone the board has closed to. */}
          <View style={styles.answers}>
            <TextLink label="Buyers who answered you" variant="strong" onPress={() => router.push('/requirements/answers')} />
          </View>
        </View>
      </ScrollView>
      <StatusBarCover tone="properties" />
    </View>
  );
}

function Way({
  words,
  picture,
  place: { share, shape, left, bottom },
}: {
  words: string;
  picture: number | null;
  place: typeof CONTRACTOR | typeof HOUSE;
}) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const card = (width - pageEdge * 2 - CARD_GAP) / 2;
  // Room kept for the picture, so that long words make the card taller instead of lying over it.
  const room = picture === null ? undefined : (card * share) / shape + bottom;
  return (
    <View style={[styles.way, { backgroundColor: c.page, paddingBottom: room }]}>
      {picture === null ? null : (
        <Image
          source={picture}
          style={[styles.picture, { width: `${share * 100}%`, left, bottom, aspectRatio: shape }]}
          accessibilityElementsHidden
        />
      )}
      <Text style={[textStyles.rowTitle, { color: c.ink }]}>{words}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  lead: { marginTop: 10 },
  cards: { marginTop: -CARDS_UP, paddingHorizontal: pageEdge, flexDirection: 'row', gap: CARD_GAP },
  way: {
    flex: 1,
    minHeight: 356,
    overflow: 'hidden',
    padding: 16,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    boxShadow: shadows.card,
  },
  // height: undefined, or Image keeps the file's own height and ignores the ratio.
  picture: { position: 'absolute', height: undefined },
  // Over both cards, at the middle of the gap between them.
  between: {
    position: 'absolute',
    zIndex: 1,
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  or: {
    width: 46,
    height: 46,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { paddingHorizontal: pageEdge, paddingTop: 24, gap: 10 },
  then: { textAlign: 'center', marginBottom: 10 },
  answers: { alignItems: 'center' },
});
