import { useState } from 'react';
import { Stack, router, useLocalSearchParams, usePathname, useSegments } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import {
  asLeadStatus,
  leadsForListing,
  newLeadsFirst,
  RECEIVED_LIMIT,
} from '@/features/estate/myListings';
import { RefreshError } from '@/features/estate/RefreshError';
import { Art, LinkRows } from '@/features/estate/SellParts';
import { ownListPath } from '@/features/navigation/sections';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { LeadFilter } from '@/features/reveals/LeadFilter';
import { ListingLeadsFoot, ListingLeadsTop, useListingLeads } from '@/features/reveals/ListingLeads';
import { LeadFeature, LeadRow } from '@/features/reveals/LeadRow';
import { LeadSheet } from '@/features/reveals/LeadSheet';
import { useReceivedReveals } from '@/features/reveals/useReveals';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { returnPath } from '@/lib/routeGuard';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, radius, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** How far the newest lead's card reaches up over the header. */
const OVERLAP = 56;

/**
 * Leads, pushed from See all on Sell or from Account (`my-leads`): buyers who revealed the owner's number or
 * sent an enquiry (the latest 500), new ones first, the newest new one on its own
 * card. The status filter lives in the URL (`/sell/leads?status=new`). Tapping a
 * lead opens its sheet. `?listing=CODE`, from a listing's count, keeps to that
 * home and names it at the top.
 */
export function LeadsPage() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { user } = useSession();
  const params = useLocalSearchParams<{ status?: string; listing?: string }>();
  const status = asLeadStatus(params.status);
  const leads = useReceivedReveals(user?.id ?? null);
  const [openId, setOpenId] = useState<string | null>(null);
  const items = leads.data?.items ?? [];
  const code = params.listing || undefined;
  const signInBack = returnPath(useSegments(), usePathname(), code);
  const home = useListingLeads(user?.id ?? null, code);
  const about = leadsForListing(items, code);
  const shown = newLeadsFirst(status ? about.filter((lead) => lead.status === status) : about);
  const { isScrolled, scrolling } = useScrolled(code);
  const feature = shown[0]?.status === 'new' ? shown[0] : null;
  const rest = feature ? shown.slice(1) : shown;
  const open = items.find((lead) => lead.id === openId);
  const setStatus = (next: string | undefined) => router.setParams({ status: next });

  const filter = user ? (
    <LeadFilter selected={status} onSelect={(next) => setStatus(next ?? undefined)} />
  ) : null;

  const empty = () => {
    // The only lead is already on its own card above.
    if (feature) return null;
    // Signed out, the request never runs; say why instead of loading forever.
    if (!user) {
      return (
        <ScreenState
          kind="empty"
          title="Sign in to see your leads"
          message="They live on your account, so they are the same here and on the website."
          action={{ label: 'Sign in', onPress: () => router.push(`/auth?next=${encodeURIComponent(signInBack)}`) }}
        />
      );
    }
    if (leads.isPending) {
      return (
        <View style={[styles.inset, styles.loading]}>
          <LoadingSkeleton label="Loading leads" variant="row" />
        </View>
      );
    }
    if (leads.error) {
      return (
        <ScreenState
          kind="error"
          title="Couldn’t load your leads"
          message={leads.error.message}
          action={{ label: 'Try again', onPress: () => void leads.refetch() }}
        />
      );
    }
    if (status) {
      return (
        <ScreenState
          kind="empty"
          title="No leads here"
          message="No lead has this status. Change a lead’s status from its sheet."
          action={{ label: 'Show all', onPress: () => setStatus(undefined) }}
        />
      );
    }
    if (code) {
      return (
        <ScreenState
          kind="empty"
          title="No one to call here"
          message={
            // An unknown count (still loading, or failed) claims nothing.
            home.count === null
              ? 'No buyer’s details are listed here for this listing.'
              : home.count > 0
                ? 'Buyers who chose not to share their details are counted on your listing but are not listed here.'
                : 'No one has asked about this listing yet.'
          }
        />
      );
    }
    return <NoOneYet />;
  };

  return (
    <View style={styles.screen}>
      <FlatList
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        data={rest}
        keyExtractor={(lead) => lead.id}
        renderItem={({ item, index }) => (
          <View style={styles.inset}>
            <LeadRow
              lead={item}
              onOpen={() => setOpenId(item.id)}
              isFirst={index === 0}
              isLast={index === rest.length - 1}
              hasMessage
            />
          </View>
        )}
        {...scrolling}
        ListFooterComponent={
          code ? (
            <ListingLeadsFoot
              hasRows={shown.length > 0}
              total={leads.data && items.length < RECEIVED_LIMIT ? items.length : null}
              onAll={() => router.setParams({ listing: undefined, status: undefined })}
            />
          ) : null
        }
        ListHeaderComponent={
          <>
            <Stack.Screen options={{ title: 'Leads', headerShown: false }} />
            {code ? (
              <ListingLeadsTop listing={home.listing} count={home.count} overlap={feature ? OVERLAP : 0}>
                {filter}
              </ListingLeadsTop>
            ) : (
              <ScreenHeader
                leading="back"
                title="Leads"
                tone="properties"
                overlap={feature ? OVERLAP : 0}
              >
                {filter}
              </ScreenHeader>
            )}
            {feature ? (
              <View style={[styles.inset, styles.feature]}>
                <LeadFeature lead={feature} onOpen={() => setOpenId(feature.id)} />
              </View>
            ) : null}
            {leads.error && leads.data ? (
              <View style={styles.inset}>
                <RefreshError message={leads.error.message} onRetry={() => void leads.refetch()} />
              </View>
            ) : null}
            {rest.length > 0 ? <View style={feature ? styles.gap : styles.top} /> : null}
          </>
        }
        ListEmptyComponent={empty}
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={leads.isRefetching}
            onRefresh={() => {
              void leads.refetch();
              if (code) home.refetch();
            }}
          />
        }
      />
      {/* Over a photo there is no tint to match, and nothing to hide until it scrolls. */}
      {home.listing ? <StatusBarCover isShown={isScrolled} /> : <StatusBarCover tone="properties" />}
      {open ? <LeadSheet key={open.id} lead={open} onClose={() => setOpenId(null)} /> : null}
    </View>
  );
}

/** Nobody has asked: the words on navy, a house, and the way to the listings. */
function NoOneYet() {
  const c = useColors();
  const segments = useSegments();
  return (
    <View>
      <View style={[styles.tint, { backgroundColor: c.propertiesPale }]}>
        <View style={[styles.inset, styles.stretch]}>
          <View style={[styles.panel, { backgroundColor: c.ink }]}>
            <Icon name="phone" size={34} color={c.onInk} />
            <Text style={[textStyles.title, styles.panelTitle, { color: c.onInk }]} accessibilityRole="header">
              No one has asked yet
            </Text>
            <Text style={[textStyles.body, styles.panelWords, { color: c.onInk }]}>
              When a buyer asks for your number or sends an enquiry, they appear here with theirs, so
              you can call back.
            </Text>
          </View>
        </View>
        <View style={styles.house}>
          <Art name="villaCut" width={390} />
        </View>
      </View>
      <View style={[styles.inset, styles.listings]}>
        <LinkRows
          rows={[{ title: 'Your listings', value: 'Manage', onPress: () => router.push(ownListPath(segments, '/sell/listings')) }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  inset: { paddingHorizontal: pageEdge },
  stretch: { alignSelf: 'stretch' },
  top: { height: 20 },
  loading: { paddingTop: 20 },
  gap: { height: 16 },
  feature: { marginTop: -OVERLAP },
  tint: { alignItems: 'center' },
  panel: {
    paddingHorizontal: 24,
    paddingTop: 26,
    paddingBottom: 28,
    borderTopLeftRadius: 6,
    borderTopRightRadius: radius.sheet,
    borderBottomLeftRadius: radius.sheet,
    borderBottomRightRadius: radius.sheet,
  },
  panelTitle: { marginTop: 16 },
  panelWords: { marginTop: 10 },
  house: { marginTop: 24, overflow: 'hidden' },
  listings: { paddingTop: 16 },
});
