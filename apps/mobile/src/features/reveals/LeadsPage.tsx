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
import { ownListPath } from '@/features/navigation/sections';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { LeadFilter } from '@/features/reveals/LeadFilter';
import {
  ListingLeadsFoot,
  ListingLeadsTop,
  useListingLeads,
} from '@/features/reveals/ListingLeads';
import { LeadFeature, LeadRow } from '@/features/reveals/LeadRow';
import { LeadSheet } from '@/features/reveals/LeadSheet';
import { useReceivedReveals } from '@/features/reveals/useReveals';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { returnPath } from '@/lib/routeGuard';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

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
  const segments = useSegments();
  const signInBack = returnPath(segments, usePathname(), code);
  const home = useListingLeads(user?.id ?? null, code);
  const about = leadsForListing(items, code);
  const shown = newLeadsFirst(status ? about.filter((lead) => lead.status === status) : about);
  const feature = shown[0]?.status === 'new' ? shown[0] : null;
  const rest = feature ? shown.slice(1) : shown;
  const open = items.find((lead) => lead.id === openId);
  // The API sends the latest 500 only, so past that a count would be wrong.
  const isAllHere = leads.data !== undefined && items.length < RECEIVED_LIMIT;
  const setStatus = (next: string | undefined) => router.setParams({ status: next });

  // Nothing to filter for someone nobody has asked.
  const filter =
    user && (status || !leads.data || about.length > 0) ? (
      <LeadFilter
        selected={status}
        onSelect={(next) => setStatus(next ?? undefined)}
        countOf={
          isAllHere
            ? (id) => (id ? about.filter((lead) => lead.status === id).length : about.length)
            : undefined
        }
      />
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
          action={{
            label: 'Sign in',
            onPress: () => router.push(`/auth?next=${encodeURIComponent(signInBack)}`),
          }}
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
    return (
      <ScreenState
        kind="empty"
        icon="phone"
        title="No one has asked yet"
        message="When a buyer asks for your number or sends an enquiry, they appear here with theirs, so you can call back."
        action={{
          label: 'See my listings',
          onPress: () => router.push(ownListPath(segments, '/sell/listings')),
        }}
      />
    );
  };

  return (
    <View style={styles.screen}>
      <FlatList
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.surface }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        data={rest}
        keyExtractor={(lead) => lead.id}
        renderItem={({ item, index }) => {
          // New ones come first, so the list changes from new to earlier once.
          const isNew = item.status === 'new';
          const isFirst = index === 0 || (rest[index - 1]?.status === 'new') !== isNew;
          const isLast = index === rest.length - 1 || (rest[index + 1]?.status === 'new') !== isNew;
          return (
            <View style={styles.inset}>
              {isFirst && feature ? (
                <View style={styles.group}>
                  <SectionTitle title={isNew ? 'Also new' : 'Earlier'} />
                </View>
              ) : null}
              <LeadRow
                lead={item}
                onOpen={() => setOpenId(item.id)}
                isFirst={isFirst}
                isLast={isLast}
                hasMessage
              />
            </View>
          );
        }}
        ListFooterComponent={
          code ? (
            <ListingLeadsFoot
              hasRows={shown.length > 0}
              total={leads.data && items.length < RECEIVED_LIMIT ? items.length : null}
              onAll={() => router.setParams({ listing: undefined, status: undefined })}
            />
          ) : shown.length > 0 ? (
            <Text style={[textStyles.note, styles.foot, { color: c.muted }]}>
              These buyers agreed to share their number with you. Please call only about your
              listing.
            </Text>
          ) : null
        }
        ListHeaderComponent={
          <>
            <Stack.Screen options={{ title: 'Leads', headerShown: false }} />
            {code ? (
              <ListingLeadsTop listing={home.listing} count={home.count} filter={filter} />
            ) : (
              <ScreenHeader leading="back" title="Leads" below={filter} />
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
            {rest.length > 0 && !feature ? <View style={styles.top} /> : null}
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
      <StatusBarCover />
      {open ? <LeadSheet key={open.id} lead={open} onClose={() => setOpenId(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  inset: { paddingHorizontal: pageEdge },
  top: { height: 12 },
  loading: { paddingTop: 12 },
  feature: { marginTop: 12 },
  group: { marginTop: 20, marginBottom: 10 },
  foot: { paddingHorizontal: pageEdge, paddingTop: 16, textAlign: 'center' },
});
