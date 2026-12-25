import { Stack } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicProvider } from '@buybuild/contracts/types';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { Button } from '@/features/ui/Button';
import { CountTiles } from '@/features/ui/CountTiles';
import { FactRows } from '@/features/ui/FactRows';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { BusinessHero } from './BusinessHero';
import { InterestSent } from './InterestSent';
import type { businessViewer } from './myBusinesses';
import { OwnBusinessNote, OwnBusinessRows } from './OwnBusinessPanel';
import { tradeAndPlace } from './providerDisplay';
import { PastWorkRow } from './PastWorkRow';
import { BusinessContact } from './BusinessContact';
import { useBusinessViewer, useOwnBusiness, usePastWork } from './useProviders';
import { useSendInterest, type SendInterest } from './useSendInterest';
import { WhatTheyDo } from './WhatTheyDo';
import { WorkNeededSheet } from './WorkNeededSheet';

const PAGE_END = 40;

/**
 * No rating: no review can be written anywhere yet, so any rating in the data
 * would be one nobody gave. The picture is of the trade; the API has none of the
 * business. The number comes from the contact panel, only when asked for.
 */
export function BusinessPage({
  provider: listed,
  onBack,
}: {
  provider: PublicProvider;
  onBack: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const { isScrolled, scrolling } = useScrolled();
  const interest = useSendInterest();
  const viewer = useBusinessViewer(listed.listingCode);
  // Its owner reads their own row: the public answer is cached and can be a minute old after an edit.
  const own = useOwnBusiness(listed.listingCode);
  const provider = own ?? listed;
  // Nothing about past work is shown until there is some.
  const work = usePastWork(listed.listingCode).data ?? [];

  if (interest.sent) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false, title: 'Interest sent' }} />
        <InterestSent {...interest.sent} onClose={interest.close} />
      </>
    );
  }

  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const also = provider.alsoCategories ?? [];

  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: provider.businessName }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        {...scrolling}
        style={{ backgroundColor: c.page }}
        contentContainerStyle={{ paddingBottom: PAGE_END + bottomInset }}
      >
        <BusinessHero
          trade={provider.category}
          name={provider.businessName}
          code={provider.listingCode}
          onBack={onBack}
        />
        <View style={sides}>
          <OverlapCard lift={56}>
            <BusinessCard provider={provider} interest={interest} viewer={viewer} />
          </OverlapCard>
          {viewer === 'owner' ? (
            <OwnBusinessRows business={provider} />
          ) : work.length > 0 ? (
            <PastWorkRow listingCode={provider.listingCode} work={work} />
          ) : null}
          {also.length > 0 ? (
            <View style={styles.block}>
              <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
                What they do
              </Text>
              <View style={styles.under}>
                <WhatTheyDo
                  trades={[
                    provider.category,
                    ...also.filter((trade) => trade !== provider.category),
                  ]}
                />
              </View>
            </View>
          ) : null}
          {provider.about ? (
            <View style={styles.block}>
              <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
                About
              </Text>
              <Text style={[textStyles.body, styles.about, { color: c.ink }]} selectable>
                {provider.about}
              </Text>
            </View>
          ) : null}
          <View style={styles.listing}>
            <FactRows
              facts={[
                ...(provider.isVerified ? [{ label: 'Status', value: 'Verified' }] : []),
                { label: 'Listing', value: provider.listingCode },
              ]}
            />
          </View>
          {viewer === 'customer' ? (
            <View style={styles.report}>
              <ReportOrBlock subject={{ kind: 'provider', code: provider.listingCode }} onBlocked={onBack} />
            </View>
          ) : null}
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="services" />
      <WorkNeededSheet interest={interest} />
    </>
  );
}

/**
 * The card over the picture: who they are, their figures, and the two ways to
 * reach them. Its owner is told it is theirs instead.
 */
function BusinessCard({
  provider,
  interest,
  viewer,
}: {
  provider: PublicProvider;
  interest: SendInterest;
  viewer: ReturnType<typeof businessViewer>;
}) {
  const c = useColors();
  const { experienceYears: years, projectsCompleted: projects } = provider;
  const tiles = [
    { value: years, label: years === 1 ? 'Year in business' : 'Years in business' },
    { value: projects, label: projects === 1 ? 'Project' : 'Projects' },
  ].filter((tile) => tile.value > 0);
  const { isSending, error } = interest.of(provider.listingCode);

  return (
    <View style={styles.card}>
      <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
        {provider.businessName}
      </Text>
      <Text style={[textStyles.label, styles.trade, { color: c.ink }]}>
        {tradeAndPlace(provider)}
      </Text>
      <Text style={[textStyles.bodySmall, { color: c.muted }]}>
        {[provider.city, provider.pincode].filter(Boolean).join(' ')}
      </Text>
      <View style={styles.actions}>
        {tiles.length > 0 ? (
          <CountTiles tiles={tiles} tone="services" highlight={0} size="large" />
        ) : null}
        {viewer === 'owner' ? (
          <OwnBusinessNote />
        ) : (
          <>
            <Button
              label="I’m interested"
              onPress={() => interest.send(provider)}
              isLoading={isSending || viewer === 'unknown'}
            />
            <Text style={[textStyles.note, styles.note, { color: c.muted }]}>
              They see that someone is interested, never who
            </Text>
            {error ? (
              <Text
                style={[textStyles.note, styles.note, { color: c.danger }]}
                accessibilityRole="alert"
              >
                {error}
              </Text>
            ) : null}
            {/* Not drawn, and kept: the number, asked for through its own confirm step. */}
            {viewer === 'customer' ? (
              <BusinessContact provider={provider} />
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 2 },
  trade: { marginTop: 4 },
  actions: { marginTop: 14, gap: 12 },
  note: { textAlign: 'center' },
  block: { marginTop: 36 },
  under: { marginTop: 14 },
  about: { marginTop: 10 },
  listing: { marginTop: 24 },
  report: { marginTop: 16, alignSelf: 'center' },
});
