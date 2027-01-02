import { Stack } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicProvider } from '@buybuild/contracts/types';
import { OfferingsCard } from '@/features/experts/OfferingsCard';
import { QualificationsCard } from '@/features/experts/QualificationsCard';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { Button } from '@/features/ui/Button';
import { FactRows } from '@/features/ui/FactRows';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { BusinessHero } from './BusinessHero';
import { Figures } from './Figures';
import { InterestSent } from './InterestSent';
import { OwnBusinessNote, OwnBusinessRows } from './OwnBusinessPanel';
import { tradeAndPlace } from './providerDisplay';
import { tradeCrop, tradeIcon, tradePicture } from './tradePhotos';
import { OthersInTrade } from './OthersInTrade';
import { PastWorkRow } from './PastWorkRow';
import { SendError } from './ProviderRow';
import { BusinessContact } from './BusinessContact';
import { useBusinessProfile, useBusinessViewer, useOwnBusiness, usePastWork } from './useProviders';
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
  // Only what was added on the website; while loading or on error, the page does without.
  const details = useBusinessProfile(listed.listingCode).data;

  if (interest.sent) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false, title: 'Interest sent' }} />
        <InterestSent {...interest.sent} pageOf={listed.listingCode} onClose={interest.close} />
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
        style={{ backgroundColor: c.surface }}
        contentContainerStyle={{ paddingBottom: PAGE_END + bottomInset }}
      >
        <BusinessHero
          trade={provider.category}
          name={provider.businessName}
          code={provider.listingCode}
          onBack={onBack}
        />
        <View style={sides}>
          <OverlapCard>
            <Who provider={provider} />
          </OverlapCard>
          {viewer === 'owner' ? (
            <>
              <OverlapCard>
                <OwnBusinessNote />
              </OverlapCard>
              <OwnBusinessRows business={provider} />
            </>
          ) : (
            <OverlapCard>
              <Ask provider={provider} interest={interest} isChecking={viewer === 'unknown'} />
            </OverlapCard>
          )}
          {viewer !== 'owner' && work.length > 0 ? (
            <PastWorkRow listingCode={provider.listingCode} work={work} />
          ) : null}
          {also.length > 0 ? (
            <OverlapCard>
              <View style={styles.block}>
                <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
                  What they do
                </Text>
                <WhatTheyDo
                  trades={[
                    provider.category,
                    ...also.filter((trade) => trade !== provider.category),
                  ]}
                />
              </View>
            </OverlapCard>
          ) : null}
          <OfferingsCard offerings={details?.offerings ?? []} icon={tradeIcon(provider.category)} />
          {provider.about ? (
            <OverlapCard>
              <View style={styles.block}>
                <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
                  About
                </Text>
                <Text style={[textStyles.body, { color: c.ink }]} selectable>
                  {provider.about}
                </Text>
              </View>
            </OverlapCard>
          ) : null}
          {details?.profile ? <QualificationsCard profile={details.profile} /> : null}
          <OverlapCard>
            {/* The number is asked for through its own confirm step; no part of it is here. */}
            {viewer === 'customer' ? <BusinessContact provider={provider} /> : null}
            <FactRows facts={[{ label: 'Listing', value: provider.listingCode }]} />
            {viewer === 'customer' ? (
              <View style={styles.report}>
                <Text style={[textStyles.body, styles.grow, { color: c.ink }]}>
                  Something not right?
                </Text>
                <ReportOrBlock
                  subject={{ kind: 'provider', code: provider.listingCode }}
                  head={<Reported provider={provider} />}
                  onBlocked={onBack}
                />
              </View>
            ) : null}
          </OverlapCard>
          {viewer === 'owner' ? null : <OthersInTrade provider={provider} interest={interest} />}
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      <WorkNeededSheet interest={interest} />
    </>
  );
}

/** At the top of the report sheet, so it is plain who it is about. */
function Reported({ provider }: { provider: PublicProvider }) {
  const c = useColors();
  const picture = tradePicture(provider.category);
  return (
    <View style={styles.reported} accessible>
      <View style={styles.reportedPhoto}>
        <Photo
          source={picture}
          crop={tradeCrop(picture)}
          fallbackIcon={tradeIcon(provider.category)}
          iconSize={24}
          emptyColor={c.tint}
        />
      </View>
      <View style={styles.grow}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{provider.businessName}</Text>
        <Text style={[textStyles.note, { color: c.muted }]}>{tradeAndPlace(provider)}</Text>
      </View>
    </View>
  );
}

/** Who they are, and their figures. */
function Who({ provider }: { provider: PublicProvider }) {
  const c = useColors();
  const { experienceYears: years, projectsCompleted: projects } = provider;
  const figures = [
    { value: years, label: years === 1 ? 'Year in business' : 'Years in business' },
    { value: projects, label: projects === 1 ? 'Project' : 'Projects' },
  ].filter((figure) => figure.value > 0);
  return (
    <View style={styles.who}>
      <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
        {provider.businessName}
      </Text>
      <Text style={[textStyles.body, { color: c.muted }]}>
        {tradeAndPlace(provider)}
        {'\n'}
        {[provider.city, provider.pincode].filter(Boolean).join(' ')}
      </Text>
      {figures.length > 0 ? (
        <View style={[styles.figures, { borderColor: c.line }]}>
          <Figures figures={figures} />
        </View>
      ) : null}
    </View>
  );
}

/** "I'm interested", and what the business is told. */
function Ask({
  provider,
  interest,
  isChecking,
}: {
  provider: PublicProvider;
  interest: SendInterest;
  /** Not known yet whether it is their own. */
  isChecking: boolean;
}) {
  const c = useColors();
  const { isSending, error } = interest.of(provider.listingCode);
  return (
    <View style={styles.block}>
      <View>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>Like the look of them?</Text>
        <Text style={[textStyles.note, { color: c.muted }]}>
          They see that someone is interested, never who.
        </Text>
      </View>
      <Button
        label="I’m interested"
        onPress={() => interest.send(provider)}
        isLoading={isSending || isChecking}
      />
      <SendError message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  who: { gap: 4 },
  figures: { marginTop: 10, paddingTop: 12, borderTopWidth: 1 },
  block: { gap: 10 },
  reported: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reportedPhoto: {
    width: 52,
    height: 52,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  report: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  grow: { flexGrow: 1 },
});
