import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { YourApplication } from '@/features/estate/ApplicationCard';
import { MyListingBrief, MyListingCard } from '@/features/estate/MyListingRow';
import {
  askedByCode,
  askedThisMonth,
  hubListings,
  peopleCount,
  RECEIVED_LIMIT,
} from '@/features/estate/myListings';
import { sellFace } from '@/features/estate/sellFace';
import { Loaded, Problem } from '@/features/estate/SellLoaded';
import { Art, PromoTile } from '@/features/estate/SellParts';
import {
  NoLeadsYet,
  PageName,
  PostCard,
  SellApplying,
  SellHeader,
  SellLoading,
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
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { bigNumberMaxScale, pageEdge, radius, refreshColors, scale, textStyles } from '@/lib/theme';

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
        style={{ backgroundColor: c.page }}
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
        refreshControl={
          user ? (
            <RefreshControl {...refreshColors} refreshing={isRefreshing} onRefresh={refresh} />
          ) : undefined
        }
      >
        {screen}
        {face()}
        {user && which === 'applying' ? shop : null}
      </ScrollView>
      <StatusBarCover tone="properties" />
    </>
  );
}

interface HubProps {
  listings: ReturnType<typeof useMyListings>;
  leads: ReturnType<typeof useReceivedReveals>;
  counts: ReturnType<typeof useReceivedRevealCounts>;
  isProfessional: boolean;
  /** The way to a shop's enquiries, under Post a property. */
  shop: ReactNode;
  /** The application and the business, under everything drawn. */
  extras: ReactNode;
}

function Hub({ listings, leads, counts, isProfessional, shop, extras }: HubProps) {
  const c = useColors();
  const window = useWindowDimensions();
  const [openId, setOpenId] = useState<string | null>(null);
  const items = leads.data?.items ?? [];
  const shown = items.slice(0, LEADS_SHOWN);
  const open = items.find((lead) => lead.id === openId);
  const askedFor = askedByCode(counts.data);
  const [first, ...others] = hubListings(listings.data ?? [], LISTINGS_SHOWN);
  const liveCount = listings.data?.filter((listing) => listing.status === 'published').length;
  // The API hands back at most this many, so past it the count is not known.
  const all = items.length > 0 && items.length < RECEIVED_LIMIT ? ` ${items.length}` : '';
  // Drawn 390 of 412 wide, running 8 off the right edge.
  const villaWidth = Math.min(390, window.width / scale);

  return (
    <>
      <SellHeader overlap={10}>
        <PageName />
        <Headline
          people={leads.data ? peopleCount(askedThisMonth(items, new Date())) : null}
          isLoading={leads.isPending}
          liveCount={liveCount}
        />
        <View style={styles.villa}>
          <Art name="villaCut" width={villaWidth} />
        </View>
      </SellHeader>
      <PostCard lift={34}>
        <Button label="Post a property" icon="plus" onPress={() => router.push('/sell/property')} />
        <Text style={[textStyles.note, styles.postNote, { color: c.muted }]}>
          {isProfessional
            ? 'For sale or rent. Agents’ and builders’ listings wait for our approval before they go live.'
            : 'For sale or rent.\nOwners’ listings go live straight away.'}
        </Text>
      </PostCard>
      {shop}

      <View style={[styles.inset, styles.leads]}>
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

      <View style={[styles.inset, styles.listings]}>
        <SectionTitle
          title="Your listings"
          action={{ label: 'Manage', onPress: () => router.push('/sell/listings') }}
        />
        <Loaded query={listings} what="listings" skeletons={2}>
          {listings.data?.length === 0 ? (
            <Text style={[textStyles.body, { color: c.muted }]}>
              Nothing posted yet. What you post shows here, with how many people asked about it.
            </Text>
          ) : null}
          <View style={styles.cards}>
            {first ? <MyListingCard listing={first} askedCount={askedFor(first.listingCode)} /> : null}
            {others.map((listing) => (
              <MyListingBrief
                key={listing.id}
                listing={listing}
                askedCount={askedFor(listing.listingCode)}
              />
            ))}
          </View>
        </Loaded>
      </View>

      <Promos />

      {extras}
      {open ? <LeadSheet key={open.id} lead={open} onClose={() => setOpenId(null)} /> : null}
    </>
  );
}

function Promos() {
  return (
    <View style={[styles.inset, styles.promos]}>
      <PromoTile
        size="half"
        title="Buyer requirements"
        message="See what buyers and tenants want"
        tone="properties"
        art="houseCut"
        artWidth={190}
        artSide="left"
        artInset={12}
        artCrop={6}
        minHeight={236}
        onPress={() => router.push('/requirements/board')}
      />
      <PromoTile
        size="half"
        title="List your business"
        message="People who need your work can find you"
        tone="services"
        art="engineerCut"
        artWidth={132}
        artSide="right"
        artInset={6}
        artCrop={66}
        minHeight={236}
        onPress={() => router.push('/sell/service')}
      />
    </View>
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
      accessibilityLabel={isLoading ? 'Loading how many people asked for your number this month' : undefined}
      accessibilityState={{ busy: isLoading }}
      style={styles.headline}
    >
      {isLoading ? <View style={[styles.waiting, { backgroundColor: c.page }]} /> : null}
      {people ? (
        <Text
          style={[textStyles.bigNumber, { color: c.ink }]}
          maxFontSizeMultiplier={bigNumberMaxScale}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {people}
        </Text>
      ) : null}
      {people || isLoading ? (
        <Text style={[textStyles.heading, styles.askedLine, { color: c.ink }]}>
          asked for your number this month
        </Text>
      ) : null}
      {liveCount === undefined ? null : (
        <Text style={[textStyles.body, styles.live, { color: c.ink }]}>
          {`${liveCount} ${liveCount === 1 ? 'listing' : 'listings'} live`}
        </Text>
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
    <View style={[styles.inset, styles.extra]}>
      <SectionTitle title="Your business" />
      <Loaded query={providers} what="businesses" skeletons={1}>
        <View style={styles.businesses}>
          {providers.data?.map((business) => (
            <MyBusinessRow key={business.listingCode} business={business} />
          ))}
        </View>
        {isNoteShown ? (
          <Text style={[textStyles.note, styles.verified, { color: c.muted }]}>
            Being listed is not being verified. A verified badge is something our team adds after
            checking.
          </Text>
        ) : null}
      </Loaded>
    </View>
  );
}

const styles = StyleSheet.create({
  inset: { paddingHorizontal: pageEdge },
  headline: { marginTop: 10 },
  waiting: { width: '55%', minHeight: 84 * scale, borderRadius: radius.pill },
  askedLine: { marginTop: 4 },
  live: { marginTop: 2 },
  // Stands on the tint's foot, past the header's 24 and the 10 more under it.
  villa: { alignSelf: 'flex-end', marginTop: 32, marginRight: -pageEdge - 8 * scale, marginBottom: -34 },
  postNote: { marginTop: 10, textAlign: 'center' },
  leads: { paddingTop: 28 },
  listings: { paddingTop: 36 },
  cards: { gap: 12 },
  // Wraps to one tile a row where a title word would not fit half.
  promos: { paddingTop: 36, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  extra: { paddingTop: 52 },
  businesses: { gap: 28 },
  verified: { marginTop: 24 },
});
