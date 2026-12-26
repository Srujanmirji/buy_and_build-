import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { YourApplication } from '@/features/estate/ApplicationCard';
import { MyListingRow } from '@/features/estate/MyListingRow';
import {
  askedByCode,
  askedThisMonth,
  hubListings,
  peopleCount,
  RECEIVED_LIMIT,
} from '@/features/estate/myListings';
import { sellFace } from '@/features/estate/sellFace';
import { Loaded, Problem } from '@/features/estate/SellLoaded';
import {
  HouseBeside,
  NoLeadsYet,
  PostCard,
  SellApplying,
  SellCards,
  SellHeader,
  SellLoading,
  SellMore,
  SellNothingYet,
  SellSignedOut,
} from '@/features/estate/SellViews';
import { useMyListings } from '@/features/estate/useListings';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { useMyAgentApplication } from '@/features/professional/useMyAgentApplication';
import { LeadRow } from '@/features/reveals/LeadRow';
import { LeadSheet } from '@/features/reveals/LeadSheet';
import { useReceivedRevealCounts, useReceivedReveals } from '@/features/reveals/useReveals';
import { ShopEnquiriesLink } from '@/features/seller/ShopEnquiriesLink';
import { MyBusinessRow } from '@/features/trades/MyBusinessRow';
import { useMyProviders } from '@/features/trades/useProviders';
import { Badge } from '@/features/ui/Badge';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { displayMaxScale, radius, refreshColors, textStyles } from '@/lib/theme';

/** The hub shows the latest few; See all and Manage open the full lists. */
const LEADS_SHOWN = 3;
const LISTINGS_SHOWN = 2;

/**
 * The Sell tab: a place, not an action. Page 2 draws it four ways: signed out,
 * nothing posted yet, an agent or builder application in progress, and the hub
 * (how many asked this month, Post a property, recent leads, the listings).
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
  const queryClient = useQueryClient();

  const screen = <Stack.Screen options={{ title: 'Sell', headerShown: false }} />;
  if (isRestoring) return screen;

  const queries = [listings, leads, counts, providers, application];
  const isRefreshing = queries.some((query) => query.isRefetching);
  const refresh = () => {
    queries.forEach((query) => void query.refetch());
    // Whether there is a shop is asked by its own link.
    void queryClient.invalidateQueries({ queryKey: ['seller-application'] });
  };

  const liveCount = listings.data?.filter((listing) => listing.status === 'published').length;
  const asked = leads.data ? askedThisMonth(leads.data.items, new Date()) : null;
  const which = sellFace({
    // Not `isPending` alone: a Try again after a failure is pending too, and must not clear the page.
    isLoading: [listings, leads, application].some((query) => query.isPending && !query.isFetched),
    application: application.data?.status,
    listings: listings.data?.length,
    leads: leads.data?.items.length,
  });
  const extras = (
    <>
      <YourApplication query={application} />
      <YourBusiness providers={providers} isNoteShown={which !== 'nothing'} />
    </>
  );
  const shop = <ShopEnquiriesLink userId={userId} />;

  const face = () => {
    if (!user) return <SellSignedOut />;
    if (which === 'loading') return <SellLoading />;
    if (which === 'applying' && application.data) {
      const problem = listings.error ?? leads.error;
      return (
        <SellApplying
          application={application.data}
          counts={asked !== null && liveCount !== undefined ? { asked, live: liveCount } : null}
          countsProblem={
            problem ? (
              <Problem what="numbers" message={problem.message} onRetry={refresh} />
            ) : (
              <LoadingSkeleton label="Loading your numbers" variant="row" count={1} />
            )
          }
          extras={shop}
        />
      );
    }
    if (which === 'nothing') {
      return (
        <SellNothingYet
          extras={
            <>
              {shop}
              {extras}
            </>
          }
        />
      );
    }
    return (
      <Hub
        listings={listings}
        leads={leads}
        counts={counts}
        userId={userId}
        isProfessional={Boolean(application.data)}
        shop={shop}
        extras={extras}
      />
    );
  };

  return (
    <>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.surface }}
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
        refreshControl={
          user ? (
            <RefreshControl {...refreshColors} refreshing={isRefreshing} onRefresh={refresh} />
          ) : undefined
        }
      >
        {screen}
        {face()}
      </ScrollView>
      <StatusBarCover />
    </>
  );
}

interface HubProps {
  userId: string | null;
  listings: ReturnType<typeof useMyListings>;
  leads: ReturnType<typeof useReceivedReveals>;
  counts: ReturnType<typeof useReceivedRevealCounts>;
  isProfessional: boolean;
  /** The way to a shop's enquiries, under Post a property. */
  shop: ReactNode;
  /** The application and the business, under everything drawn. */
  extras: ReactNode;
}

function Hub({ userId, listings, leads, counts, isProfessional, shop, extras }: HubProps) {
  const c = useColors();
  const [openId, setOpenId] = useState<string | null>(null);
  const items = leads.data?.items ?? [];
  const shown = items.slice(0, LEADS_SHOWN);
  const open = items.find((lead) => lead.id === openId);
  const askedFor = askedByCode(counts.data);
  const [first, ...others] = hubListings(listings.data ?? [], LISTINGS_SHOWN);
  const liveCount = listings.data?.filter((listing) => listing.status === 'published').length;
  // The API hands back at most this many, so past it the count is not known.
  const all = items.length > 0 && items.length < RECEIVED_LIMIT ? ` ${items.length}` : '';

  return (
    <>
      <SellHeader picture={<HouseBeside />}>
        <Headline
          people={leads.data ? peopleCount(askedThisMonth(items, new Date())) : null}
          isLoading={leads.isPending}
          liveCount={liveCount}
        />
      </SellHeader>
      <SellCards>
        <PostCard
          note={
            isProfessional
              ? 'For sale or rent. Agents’ and builders’ listings wait for our approval before they go live.'
              : 'For sale or rent, and free. Owners’ listings go live straight away.'
          }
        />
        {shop}

        <View style={styles.section}>
          <SectionTitle
            title="Recent leads"
            action={{ label: `See all${all}`, onPress: () => router.push('/sell/leads') }}
          />
          <Loaded query={leads} what="leads" skeletons={2}>
            {shown.length === 0 ? (
              <NoLeadsYet />
            ) : (
              <View>
                {shown.map((lead, index) => (
                  <LeadRow
                    key={lead.id}
                    lead={lead}
                    onOpen={() => setOpenId(lead.id)}
                    isFirst={index === 0}
                    isLast={index === shown.length - 1}
                  />
                ))}
              </View>
            )}
          </Loaded>
        </View>

        <View style={styles.section}>
          <SectionTitle
            title="Your listings"
            action={{ label: 'Manage all', onPress: () => router.push('/sell/listings') }}
          />
          <Loaded query={listings} what="listings" skeletons={2}>
            {listings.data?.length === 0 ? (
              <Text style={[textStyles.bodySmall, { color: c.muted }]}>
                Nothing posted yet. What you post shows here, with how many people asked about it.
              </Text>
            ) : null}
            <View style={styles.cards}>
              {first ? (
                <MyListingRow listing={first} askedCount={askedFor(first.listingCode)} isLarge />
              ) : null}
              {others.map((listing) => (
                <MyListingRow
                  key={listing.id}
                  listing={listing}
                  askedCount={askedFor(listing.listingCode)}
                />
              ))}
            </View>
          </Loaded>
        </View>

        <SellMore userId={userId} city={listings.data?.[0]?.city} />
        {extras}
      </SellCards>
      {open ? <LeadSheet key={open.id} lead={open} onClose={() => setOpenId(null)} /> : null}
    </>
  );
}

/** "5 people / asked for your number this month / 2 listings live". Left out if the leads could not be loaded: their section says why. */
function Headline({
  people,
  isLoading,
  liveCount,
}: {
  people: string | null;
  isLoading: boolean;
  liveCount: number | undefined;
}) {
  const c = useColors();
  return (
    <View
      accessible
      accessibilityLabel={
        isLoading ? 'Loading how many people asked for your number this month' : undefined
      }
      accessibilityState={{ busy: isLoading }}
      style={styles.headline}
    >
      {isLoading ? <View style={[styles.waiting, { backgroundColor: c.onHeader }]} /> : null}
      {people ? (
        <Text
          style={[textStyles.display, { color: c.onHeader }]}
          maxFontSizeMultiplier={displayMaxScale}
        >
          {people}
        </Text>
      ) : null}
      {people || isLoading ? (
        <Text style={[textStyles.rowTitle, { color: c.onHeader }]}>
          asked for your number this month
        </Text>
      ) : null}
      {liveCount === undefined ? null : (
        <View style={styles.live}>
          <Badge label={`${liveCount} ${liveCount === 1 ? 'listing' : 'listings'} live`} />
        </View>
      )}
    </View>
  );
}

/** The owner's businesses, which page 2 does not draw: kept, with what "listed" does not mean. */
function YourBusiness({
  providers,
  isNoteShown,
}: {
  providers: ReturnType<typeof useMyProviders>;
  isNoteShown: boolean;
}) {
  const c = useColors();
  if (!providers.data?.length && !providers.error) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="Your business" />
      <Loaded query={providers} what="businesses" skeletons={1}>
        <View style={[styles.businesses, { backgroundColor: c.page }]}>
          {providers.data?.map((business) => (
            <MyBusinessRow key={business.listingCode} business={business} />
          ))}
        </View>
        {isNoteShown ? (
          <Text style={[textStyles.caption, styles.verified, { color: c.muted }]}>
            Listed does not mean checked. Our team checks papers separately.
          </Text>
        ) : null}
      </Loaded>
    </View>
  );
}

const styles = StyleSheet.create({
  headline: { gap: 2 },
  waiting: { width: '55%', minHeight: 36, opacity: 0.3, borderRadius: radius.pill },
  live: { marginTop: 8 },
  section: { marginTop: 8 },
  cards: { gap: 12 },
  businesses: { gap: 20, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  verified: { marginTop: 12 },
});
