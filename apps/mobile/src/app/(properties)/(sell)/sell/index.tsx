import type { ReactNode } from 'react';
import { Stack, router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MyListingBrief, MyListingCard } from '@/features/estate/MyListingRow';
import { RefreshError } from '@/features/estate/RefreshError';
import { askedByCode, askedThisMonth, hubListings, peopleCount } from '@/features/estate/myListings';
import { useMyListings } from '@/features/estate/useListings';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { LeadRow } from '@/features/reveals/LeadRow';
import { useReceivedRevealCounts, useReceivedReveals } from '@/features/reveals/useReveals';
import { AgentApplicationCard } from '@/features/professional/AgentApplicationCard';
import { useMyAgentApplication } from '@/features/professional/useMyAgentApplication';
import { MyBusinessRow } from '@/features/trades/MyBusinessRow';
import { useMyProviders } from '@/features/trades/useProviders';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { displayMaxScale, pageEdge, radius, refreshColors, textStyles } from '@/lib/theme';

/** The hub shows the latest few; See all and Manage open the full lists. */
const LEADS_SHOWN = 3;
const LISTINGS_SHOWN = 2;

/**
 * The Sell tab: a place, not an action. How many people asked this month, Post a
 * property, recent leads with Call, and the owner's listings. Below them, what
 * the design does not draw: the agent application and the owner's businesses.
 *
 * Requests run in parallel, none per row.
 */
export default function Sell() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { user, isRestoring } = useSession();
  const userId = user?.id ?? null;
  const listings = useMyListings(userId);
  const leads = useReceivedReveals(userId);
  const counts = useReceivedRevealCounts(userId);
  const providers = useMyProviders(userId);
  const application = useMyAgentApplication(userId);

  const screen = <Stack.Screen options={{ title: 'Sell', headerShown: false }} />;
  if (isRestoring) return screen;

  if (!user) {
    return (
      <>
        <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.page }} contentContainerStyle={[styles.signedOut, { paddingBottom: PAGE_END + tabSpace }]}>
          {screen}
          <ScreenHeader title="Sell" />
          <ScreenState
            kind="empty"
            title="Sign in to sell"
            message="Post a property, see who asked for your number and manage your listings, here and on the website."
            action={{ label: 'Sign in', onPress: () => router.push('/auth?next=%2Fsell') }}
          />
        </ScrollView>
        <StatusBarCover />
      </>
    );
  }

  const asked = askedByCode(counts.data);
  const liveCount = listings.data?.filter((listing) => listing.status === 'published').length;
  const [first, ...others] = hubListings(listings.data ?? [], LISTINGS_SHOWN);
  const isRefreshing = listings.isRefetching || leads.isRefetching || counts.isRefetching || providers.isRefetching || application.isRefetching;
  const refresh = () => {
    void listings.refetch();
    void leads.refetch();
    void counts.refetch();
    void providers.refetch();
    void application.refetch();
  };

  return (
    <>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
        refreshControl={<RefreshControl {...refreshColors} refreshing={isRefreshing} onRefresh={refresh} />}
      >
        {screen}
        <ScreenHeader title="Sell" />
        <View style={styles.main}>
          <Headline
            people={leads.data ? peopleCount(askedThisMonth(leads.data.items, new Date())) : null}
            isLoading={leads.isPending}
            liveCount={liveCount}
          />
          <View style={styles.post}>
            <Button label="Post a property" onPress={() => router.push('/sell/property')} />
          </View>
          <Text style={[textStyles.caption, styles.postNote, { color: c.muted }]}>
            {application.data
              ? 'For sale or rent. Agents’ and builders’ listings wait for our approval before they go live.'
              : 'For sale or rent. Owners’ listings go live straight away.'}
          </Text>

          <View style={styles.leads}>
            <SectionTitle title="Recent leads" action={{ onPress: () => router.push('/sell/leads') }} />
            <Loaded query={leads} what="leads" skeletons={2}>
              {leads.data?.items.length === 0 ? (
                <Text style={[textStyles.body, { color: c.muted }]}>
                  When a buyer asks for your number, they appear here with theirs, so you can call back.
                </Text>
              ) : null}
              <View style={styles.leadRows}>
                {leads.data?.items.slice(0, LEADS_SHOWN).map((lead) => <LeadRow key={lead.id} lead={lead} />)}
              </View>
            </Loaded>
          </View>

          <View style={styles.listings}>
            <SectionTitle title="Your listings" action={{ label: 'Manage', onPress: () => router.push('/sell/listings') }} />
            <Loaded query={listings} what="listings" skeletons={2}>
              {listings.data?.length === 0 ? (
                <Text style={[textStyles.body, { color: c.muted }]}>
                  Nothing posted yet. What you post shows here, with how many people asked about it.
                </Text>
              ) : null}
              {first ? <MyListingCard listing={first} askedCount={asked(first.listingCode)} /> : null}
              {others.map((listing) => (
                <View key={listing.id} style={styles.brief}>
                  <MyListingBrief listing={listing} askedCount={asked(listing.listingCode)} />
                </View>
              ))}
            </Loaded>
          </View>

          <View style={styles.links}>
            <DisclosureRow
              size="large"
              title="Buyer requirements"
              subtitle="See what buyers and tenants want"
              onPress={() => router.push('/requirements/board')}
            />
            <DisclosureRow
              size="large"
              title="List your business"
              subtitle="People who need your work can find you"
              onPress={() => router.push('/sell/service')}
            />
          </View>

          {application.data || application.error ? (
            <View style={styles.extra}>
              <SectionTitle title="Your application" />
              <Loaded query={application} what="application" skeletons={1}>
                {application.data ? <AgentApplicationCard application={application.data} /> : null}
              </Loaded>
            </View>
          ) : null}

          {providers.data?.length || providers.error ? (
            <View style={styles.extra}>
              <SectionTitle title="Your business" />
              <Loaded query={providers} what="businesses" skeletons={1}>
                <View style={styles.leadRows}>
                  {providers.data?.map((business) => <MyBusinessRow key={business.listingCode} business={business} />)}
                </View>
                <Text style={[textStyles.caption, styles.verified, { color: c.muted }]}>
                  Being listed is not being verified. A verified badge is something our team adds after checking.
                </Text>
              </Loaded>
            </View>
          ) : null}
        </View>
      </ScrollView>
      <StatusBarCover />
    </>
  );
}

/** "5 people / asked for your number this month / 2 listings live". Left out if the leads could not be loaded: their section says why. */
function Headline({ people, isLoading, liveCount }: { people: string | null; isLoading: boolean; liveCount: number | undefined }) {
  const c = useColors();
  return (
    <View
      accessible
      accessibilityLabel={isLoading ? 'Loading how many people asked for your number this month' : undefined}
      accessibilityState={{ busy: isLoading }}
    >
      {isLoading ? <View style={[styles.waiting, { backgroundColor: c.surface }]} /> : null}
      {people ? (
        <Text style={[textStyles.display, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>
          {people}
        </Text>
      ) : null}
      {people || isLoading ? (
        <Text style={[textStyles.heading, styles.asked, { color: c.ink }]}>asked for your number this month</Text>
      ) : null}
      {liveCount === undefined ? null : (
        <Text style={[textStyles.body, styles.live, { color: c.ink }]}>
          {`${liveCount} ${liveCount === 1 ? 'listing' : 'listings'} live`}
        </Text>
      )}
    </View>
  );
}

interface LoadedProps {
  query: { data?: unknown; error: Error | null; isPending: boolean; refetch: () => Promise<unknown> };
  /** "leads", as in "Loading your leads". */
  what: string;
  skeletons: number;
  children: ReactNode;
}

/** One section's loading and error states. Plain words, not a full-screen state: the rest of the page still works. */
function Loaded({ query, what, skeletons, children }: LoadedProps) {
  const c = useColors();
  const retry = () => void query.refetch();
  if (query.isPending) {
    return (
      <View style={styles.content}>
        <LoadingSkeleton label={`Loading your ${what}`} variant="row" count={skeletons} />
      </View>
    );
  }
  if (query.error && query.data === undefined) {
    return (
      <View>
        <Text style={[textStyles.body, styles.content, { color: c.ink }]} accessibilityRole="alert">
          {`Couldn’t load your ${what}. ${query.error.message}`}
        </Text>
        <TextLink label="Try again" variant="strong" onPress={retry} />
      </View>
    );
  }
  return (
    <View style={styles.content}>
      {query.error ? <RefreshError message={query.error.message} onRetry={retry} /> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  signedOut: { flexGrow: 1 },
  // The title's row is 48 high in the design, 7 of it under the words.
  main: { paddingTop: 20, paddingHorizontal: pageEdge },
  waiting: { width: '55%', minHeight: 52, borderRadius: radius.pill },
  asked: { marginTop: 6 },
  live: { marginTop: 2 },
  post: { marginTop: 24 },
  postNote: { marginTop: 12, textAlign: 'center' },
  leads: { marginTop: 48 },
  listings: { marginTop: 52 },
  content: { marginTop: 12 },
  leadRows: { gap: 28 },
  brief: { marginTop: 32 },
  links: { marginTop: 56, gap: 32 },
  extra: { marginTop: 52 },
  verified: { marginTop: 24 },
});
