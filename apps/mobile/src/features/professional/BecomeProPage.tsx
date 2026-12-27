import { useEffect } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';
import { openSitePage, OPENS_IN_BROWSER } from '@/features/account/legalLinks';
import { ApplicationCard } from '@/features/estate/ApplicationCard';
import { Problem } from '@/features/estate/SellLoaded';
import { Block, Section, TipCard } from '@/features/estate/post/parts';
import { FactRow } from '@/features/estate/SellParts';
import { Button } from '@/features/ui/Button';
import type { IconName } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { displayMaxScale, pageEdge, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { offersApplication } from './becomePro';
import { useMyAgentApplication } from './useMyAgentApplication';

/** The website's application form; signed out there, it asks them to sign in first. */
const APPLY_PATH = '/agent/onboarding';

const GAINS: readonly { icon: IconName; title: string; note: string }[] = [
  {
    icon: 'search',
    title: 'See what buyers want',
    note: 'Buyer requirements open to you, and you can answer them.',
  },
  {
    icon: 'building',
    title: 'Add new projects',
    note: 'For builder and developer representatives, on our website.',
  },
  {
    icon: 'user',
    title: 'Keep your account',
    note: 'The same mobile number as here. No second account.',
  },
];

/** The website form's own four steps. */
const STEPS = ['Agent type', 'Your details', 'Identity', 'Submit'] as const;

const READY: readonly { icon: IconName; title: string; note: string }[] = [
  { icon: 'idCard', title: 'PAN card', note: 'The number and a scan. Write your name as it is on the card.' },
  { icon: 'lock', title: 'Aadhaar number', note: 'We keep only the last 4 digits.' },
  { icon: 'pin', title: 'Your city', note: 'Where you work.' },
  {
    icon: 'document',
    title: 'RERA certificate and address proof',
    note: 'If you have them. Builder and developer representatives can also add an authorization letter.',
  },
];

/**
 * "Become an agent or builder": what approval gives, what to keep ready, and
 * the way to the application, which is filled in on the website. Public; an
 * account that has applied sees where its application stands instead.
 */
export function BecomeProPage() {
  const c = useColors();
  const bottomInset = useBottomInset();

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 32 + bottomInset }}
      >
        <ScreenHeader leading="back">
          <Text style={[textStyles.display, { color: c.onHeader }]} accessibilityRole="header" maxFontSizeMultiplier={displayMaxScale}>
            Become an agent or builder
          </Text>
        </ScreenHeader>
        <View style={styles.page}>
          <Apply />
          <Section title="When we approve you">
            <Block>
              {GAINS.map((gain) => (
                <FactRow key={gain.title} {...gain} />
              ))}
            </Block>
          </Section>
          <Section title="Four steps">
            <Block>
              {STEPS.map((step, index) => (
                <FactRow key={step} number={index + 1} title={step} />
              ))}
            </Block>
          </Section>
          <Section title="Keep these ready">
            <Block>
              {READY.map((item) => (
                <FactRow key={item.title} {...item} />
              ))}
            </Block>
          </Section>
        </View>
      </ScrollView>
      <StatusBarCover />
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
      <Block>
        <Text style={[textStyles.body, { color: c.ink }]}>Your account is already an agent account.</Text>
      </Block>
    );
  }
  return (
    <Block>
      <Button
        label="Start your application"
        icon="external"
        onPress={() => openSitePage(APPLY_PATH)}
        accessibilityHint={OPENS_IN_BROWSER}
      />
      <Text style={[textStyles.caption, styles.center, { color: c.muted }]}>
        {`${OPENS_IN_BROWSER}. Sign in there with your mobile number.`}
      </Text>
      <TipCard icon="clock" title="We check your listings" tone="tint">
        Once you start, you post as an agent or builder, and our team checks each listing before it goes live.
      </TipCard>
    </Block>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingHorizontal: pageEdge, paddingTop: 12, gap: 12 },
  center: { textAlign: 'center' },
});
