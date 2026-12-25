import { useEffect } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { openSitePage, OPENS_IN_BROWSER } from '@/features/account/legalLinks';
import { ApplicationCard } from '@/features/estate/ApplicationCard';
import { Problem } from '@/features/estate/SellLoaded';
import { Art } from '@/features/estate/SellParts';
import { Button } from '@/features/ui/Button';
import { HouseShape } from '@/features/ui/HouseShape';
import { Icon, type IconName } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { displayMaxScale, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { offersApplication } from './becomePro';
import { useMyAgentApplication } from './useMyAgentApplication';

/** The website's application form; signed out there, it asks them to sign in first. */
const APPLY_PATH = '/agent/onboarding';
/** How far the first card reaches up over the pictures. */
const LIFT = 74;
/** What shows of the pictures, as drawn: the building's height at its 292 width. */
const ART_HEIGHT = 286;

const GAINS: readonly { icon: IconName; title: string; words: string }[] = [
  {
    icon: 'search',
    title: 'See what buyers want',
    words: 'Buyer requirements open to you, and you can answer them.',
  },
  {
    icon: 'building',
    title: 'Add new projects',
    words: 'For builder and developer representatives, on our website.',
  },
  {
    icon: 'user',
    title: 'Keep your account',
    words: 'The same mobile number as here. No second account.',
  },
];

/** The website form's own four steps. */
const STEPS = ['Agent type', 'Your details', 'Identity', 'Submit'] as const;

/**
 * "Become an agent or builder": what approval gives, what to keep ready, and
 * the way to the application, which is filled in on the website. Public; an
 * account that has applied sees where its application stands instead.
 */
export function BecomeProPage() {
  const c = useColors();
  const bottomInset = useBottomInset();

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 32 + bottomInset }}
      >
        <ScreenHeader tone="properties" leading="back" overlap={LIFT}>
          <Text
            style={[textStyles.headline, { color: c.ink }]}
            accessibilityRole="header"
            maxFontSizeMultiplier={displayMaxScale}
          >
            Become an agent or builder
          </Text>
          <View style={styles.art}>
            <View style={styles.building}>
              <Art name="officeCut" width={292} />
            </View>
            <View style={styles.person}>
              <Art name="contractorCut" width={252} />
            </View>
          </View>
        </ScreenHeader>
        <View style={styles.inset}>
          <OverlapCard lift={LIFT} padding={18}>
            <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
              When we approve you
            </Text>
            {GAINS.map((gain, index) => (
              <View
                key={gain.title}
                style={[styles.gain, index > 0 && [styles.rule, { borderColor: c.line }]]}
                accessible
              >
                <View style={[styles.tile, { backgroundColor: c.properties }]}>
                  <Icon name={gain.icon} size={24} color={c.ink} />
                </View>
                <View style={styles.flex}>
                  <Text style={[textStyles.rowTitle, { color: c.ink }]}>{gain.title}</Text>
                  <Text style={[textStyles.bodySmall, { color: c.ink }]}>{gain.words}</Text>
                </View>
              </View>
            ))}
            <Apply />
          </OverlapCard>
        </View>
        <Steps />
        <KeepReady />
      </ScrollView>
      <StatusBarCover tone="properties" />
    </View>
  );
}

/** The warning and the button, or where the account's application already stands. */
function Apply() {
  const c = useColors();
  const { user, isRestoring } = useSession();
  const application = useMyAgentApplication(user?.id ?? null);
  const { refetch } = application;

  // They apply in the browser: ask again when they come back to the app.
  useEffect(() => {
    if (!user) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refetch();
    });
    return () => subscription.remove();
  }, [user, refetch]);

  const isLoading = isRestoring || (user !== null && application.isPending && !application.error);

  if (isLoading) {
    return <LoadingSkeleton label="Loading your application" variant="row" count={1} />;
  }
  if (user && application.data === undefined) {
    return (
      <Problem
        what="application"
        message={application.error?.message ?? 'Try again.'}
        onRetry={() => void application.refetch()}
      />
    );
  }
  if (application.data) return <ApplicationCard application={application.data} isTitleShown />;
  if (user && !offersApplication(user.role, null)) {
    return (
      <Text style={[textStyles.body, styles.apply, { color: c.ink }]}>
        Your account is already an agent account.
      </Text>
    );
  }
  return (
    <View style={styles.apply}>
      <View style={[styles.warning, { backgroundColor: c.ink }]}>
        <Icon name="clock" size={22} color={c.onInk} />
        <Text style={[textStyles.bodySmall, styles.flex, { color: c.onInk }]}>
          Once you start, you post as an agent or builder, and our team checks each listing before
          it goes live.
        </Text>
      </View>
      <Button
        label="Start your application"
        icon="external"
        onPress={() => openSitePage(APPLY_PATH)}
        accessibilityHint={OPENS_IN_BROWSER}
      />
      <Text style={[textStyles.note, styles.center, { color: c.muted }]}>
        {`${OPENS_IN_BROWSER}. Sign in there with your mobile number.`}
      </Text>
    </View>
  );
}

function Steps() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const house = Math.floor((width - pageEdge * 2 - STEP_GAP * (STEPS.length - 1)) / STEPS.length);
  return (
    <View style={styles.section}>
      <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
        Four steps
      </Text>
      <View style={styles.steps}>
        {STEPS.map((step, index) => (
          <View
            key={step}
            style={{ width: house }}
            accessible
            accessibilityLabel={`Step ${index + 1}, ${step}`}
          >
            <View style={styles.house}>
              <HouseShape
                width={house}
                height={HOUSE_HEIGHT}
                fill={c.propertiesPale}
                stroke={c.ink}
              />
              <Text style={[textStyles.title, styles.number, { color: c.ink }]}>{index + 1}</Text>
            </View>
            <Text style={[textStyles.noteStrong, styles.center, { color: c.ink }]}>{step}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function KeepReady() {
  const c = useColors();
  return (
    <View style={styles.section}>
      <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
        Keep these ready
      </Text>
      <View style={styles.ready}>
        <View style={[styles.box, styles.flex, { backgroundColor: c.properties }]} accessible>
          <Icon name="idCard" size={38} color={c.ink} />
          <Text style={[textStyles.heading, styles.pan, { color: c.ink }]}>PAN card</Text>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>
            The number and a scan. Write your name as it is on the card.
          </Text>
        </View>
        <View style={styles.column}>
          <View style={[styles.box, styles.grow, { backgroundColor: c.propertiesPale }]} accessible>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>Aadhaar number</Text>
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>
              We keep only the last 4 digits.
            </Text>
          </View>
          <View style={[styles.box, styles.grow, { backgroundColor: c.propertiesPale }]} accessible>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>Your city</Text>
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>Where you work.</Text>
          </View>
        </View>
      </View>
      <Text style={[textStyles.bodySmall, styles.also, { color: c.ink }]}>
        If you have them, add your RERA certificate and address proof. Builder and developer
        representatives can also add an authorization letter.
      </Text>
    </View>
  );
}

const STEP_GAP = 6;
const HOUSE_HEIGHT = 86;
const round = { borderRadius: radius.control, borderCurve: 'continuous' } as const;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  inset: { paddingHorizontal: pageEdge },
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
  center: { textAlign: 'center' },
  // The pictures stand on the tint's foot, behind the card's top.
  art: {
    height: ART_HEIGHT * scale,
    overflow: 'hidden',
    // Past the header's side and foot padding, to the screen's edges and the tint's foot.
    marginHorizontal: -pageEdge,
    marginBottom: -(24 + LIFT),
  },
  building: { position: 'absolute', left: -34 * scale, bottom: 0 },
  person: { position: 'absolute', right: -26 * scale, bottom: -34 * scale },
  gain: { flexDirection: 'row', gap: 14, paddingVertical: 14 },
  rule: { borderTopWidth: 1 },
  tile: {
    ...round,
    width: 48 * scale,
    height: 48 * scale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  apply: { marginTop: 6, gap: 12 },
  warning: { ...round, flexDirection: 'row', gap: 12, padding: 14 },
  section: { paddingHorizontal: pageEdge, paddingTop: 36 },
  steps: { flexDirection: 'row', gap: STEP_GAP, marginTop: 14 },
  house: { height: HOUSE_HEIGHT, marginBottom: 8 },
  number: { position: 'absolute', left: 0, right: 0, top: 30, textAlign: 'center' },
  ready: { flexDirection: 'row', gap: 10, marginTop: 14 },
  column: { flex: 1, gap: 10 },
  box: { ...round, padding: 16 },
  pan: { marginTop: 'auto', paddingTop: 46, marginBottom: 4 },
  also: { marginTop: 16 },
});
