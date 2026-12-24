import { useCallback, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PublicProvider, ShowInterestRequest } from '@buybuild/contracts/types';
import { useLocation } from '@/features/location/locationStore';
import { ContactPanel } from '@/features/reveals/ContactPanel';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { InterestSent } from '@/features/trades/InterestSent';
import { interestService, tradeAndPlace, tradeLabel, tradePlural } from '@/features/trades/providerDisplay';
import { tradePhoto } from '@/features/trades/tradePhotos';
import { useShowInterest } from '@/features/trades/useInterests';
import { useProvider, useSearchArea } from '@/features/trades/useProviders';
import { Button } from '@/features/ui/Button';
import { FactRows } from '@/features/ui/FactRows';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { PhotoHero } from '@/features/ui/PhotoHero';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatTrio } from '@/features/ui/StatTrio';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { ApiError } from '@/lib/api';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const PAGE_END = 40;
/** The API's limit on the area named in an interest. */
const AREA_MAX = 80;

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/services'));

/** One business's own page. */
export default function ServiceDetail() {
  const c = useColors();
  const { code } = useLocalSearchParams<{ code: string }>();
  const { data: provider, error, isPending, refetch } = useProvider(code ?? '');

  if (provider) return <Business key={provider.listingCode} provider={provider} />;

  const isGone = !error || (error instanceof ApiError && error.status === 404);
  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false, title: 'Business' }} />
      <ScreenHeader leading="back" onLeading={goBack} isPinned />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.state}>
        {isPending ? (
          <View style={styles.loading}>
            <LoadingSkeleton label="Loading this business" variant="full" count={1} />
          </View>
        ) : isGone ? (
          <ScreenState kind="empty" title="No longer listed" message="This business is no longer listed." />
        ) : (
          <LoadFailed error={error} title="Couldn’t load this business" onRetry={() => void refetch()} />
        )}
      </ScrollView>
    </View>
  );
}

/**
 * No rating: no review can be written anywhere yet, so any rating in the data
 * would be one nobody gave. The photo is of the trade; the API has none of the
 * business. The number comes from the contact panel, only when asked for.
 */
function Business({ provider }: { provider: PublicProvider }) {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { user } = useSession();
  const { pincode } = useLocation();
  const { district } = useSearchArea(pincode, false);
  const interest = useShowInterest();
  const { isScrolled, scrolling } = useScrolled();
  const [sent, setSent] = useState<ShowInterestRequest | null>(null);
  const close = useCallback(() => setSent(null), []);

  const showInterest = () => {
    // Signed out, this is the moment people sign in; it comes back here after, and nothing is sent until they tap again.
    if (user === null) {
      router.push(`/auth?next=${encodeURIComponent(`/services/${provider.listingCode}`)}`);
      return;
    }
    // The trade, in the website's words, so the owner's counts add up. The area is the buyer's own district, if they gave one.
    const body = { service: interestService(provider.category), ...(district ? { area: district.slice(0, AREA_MAX) } : {}) };
    interest.mutate({ listingCode: provider.listingCode, ...body }, { onSuccess: () => setSent(body) });
  };

  if (sent) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false, title: 'Interest sent' }} />
        <InterestSent
          businessName={provider.businessName}
          category={provider.category}
          service={tradePlural(provider.category)}
          area={sent.area ?? null}
          onClose={close}
        />
      </>
    );
  }

  const { experienceYears: years, projectsCompleted: projects } = provider;
  const stats = [
    ...(years > 0 ? [{ value: String(years), label: years === 1 ? 'Year in business' : 'Years in business' }] : []),
    ...(projects > 0 ? [{ value: String(projects), label: projects === 1 ? 'Project' : 'Projects' }] : []),
  ];
  const services = provider.alsoCategories ?? [];

  return (
    <>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={{ paddingBottom: PAGE_END + bottomInset }}
      >
        <Stack.Screen options={{ headerShown: false, title: provider.businessName }} />
        <PhotoHero
          photo={tradePhoto(provider.category, 'page')}
          noPhotoLabel="No photo yet"
          ratio={640 / 412}
          textRise={164}
          title={provider.businessName}
          actionsGap={8}
          top={<RoundIconButton icon="chevronLeft" label="Back" onPress={goBack} variant="onPhoto" />}
        >
          <View>
            <Text style={[textStyles.heading, { color: c.ink }]}>{tradeAndPlace(provider)}</Text>
            <Text style={[textStyles.body, styles.city, { color: c.ink }]}>
              {[provider.city, provider.pincode].filter(Boolean).join(' ')}
            </Text>
            <View style={styles.action}>
              <Button label="I'm interested" onPress={showInterest} isLoading={interest.isPending} />
            </View>
            <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>They see that someone is interested, never who</Text>
            {interest.error ? (
              <Text style={[textStyles.body, styles.note, { color: c.danger }]} accessibilityRole="alert">
                {interest.error.message}
              </Text>
            ) : null}
            <View style={styles.number}>
              <ContactPanel subjectType="provider" subjectCode={provider.listingCode} who="this business" isQuiet />
            </View>
          </View>
        </PhotoHero>

        <View style={styles.body}>
          {stats.length > 0 ? (
            <View style={styles.stats}>
              <StatTrio stats={stats} tone="services" highlight={0} />
            </View>
          ) : null}

          {services.length > 0 ? (
            <View style={styles.services}>
              <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
                What they do
              </Text>
              <View style={styles.list}>
                {services.map((service) => (
                  <Text key={service} style={[textStyles.heading, { color: c.ink }]}>
                    {tradeLabel(service)}
                  </Text>
                ))}
              </View>
            </View>
          ) : null}

          {provider.about ? (
            <View style={styles.about}>
              <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
                About
              </Text>
              <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{provider.about}</Text>
            </View>
          ) : null}

          <View style={styles.report}>
            <ReportOrBlock subject={{ kind: 'provider', code: provider.listingCode }} />
          </View>

          <View style={styles.listing}>
            <FactRows
              facts={[...(provider.isVerified ? [{ label: 'Status', value: 'Verified' }] : []), { label: 'Listing', value: provider.listingCode }]}
            />
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  state: { flexGrow: 1 },
  loading: { padding: pageEdge },
  city: { marginTop: 2 },
  action: { marginTop: 24 },
  note: { marginTop: 12, textAlign: 'center' },
  number: { marginTop: 12 },
  body: { paddingHorizontal: pageEdge },
  stats: { marginTop: 44 },
  services: { marginTop: 44 },
  list: { marginTop: 14, gap: 10 },
  about: { marginTop: 52 },
  words: { marginTop: 12 },
  report: { marginTop: 28 },
  listing: { marginTop: 12 },
});
