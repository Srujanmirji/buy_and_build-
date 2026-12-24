import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import type { ReceivedContactReveal } from '@buybuild/contracts/types';
import { asLeadStatus, newLeadsFirst } from '@/features/estate/myListings';
import { RefreshError } from '@/features/estate/RefreshError';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { LeadFilter } from '@/features/reveals/LeadFilter';
import { LeadRow } from '@/features/reveals/LeadRow';
import { LeadSheet } from '@/features/reveals/LeadSheet';
import { useReceivedReveals } from '@/features/reveals/useReveals';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Space above a row: new leads are large and further apart, then a wider break before the rest. */
function gapAbove(lead: ReceivedContactReveal, previous: ReceivedContactReveal | undefined): number {
  if (!previous) return 0;
  if (lead.status === 'new') return 40;
  return previous.status === 'new' ? 48 : 32;
}

/**
 * Leads, pushed from See all on Sell: buyers who revealed the owner's number or
 * sent an enquiry (the latest 500), new ones first. The status filter lives in
 * the URL (`/sell/leads?status=new`). Tapping a lead opens its sheet: Call,
 * status and a private note.
 */
export default function Leads() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { user } = useSession();
  const params = useLocalSearchParams<{ status?: string }>();
  const status = asLeadStatus(params.status);
  const leads = useReceivedReveals(user?.id ?? null);
  const [openId, setOpenId] = useState<string | null>(null);
  const items = leads.data?.items ?? [];
  const shown = newLeadsFirst(status ? items.filter((lead) => lead.status === status) : items);
  const open = items.find((lead) => lead.id === openId);
  const setStatus = (next: string | undefined) => router.setParams({ status: next });

  const empty = () => {
    // Signed out, the request never runs; say why instead of loading forever.
    if (!user) {
      return (
        <ScreenState
          kind="empty"
          title="Sign in to see your leads"
          message="They live on your account, so they are the same here and on the website."
          action={{ label: 'Sign in', onPress: () => router.push('/auth?next=%2Fsell%2Fleads') }}
        />
      );
    }
    if (leads.isPending) {
      return (
        <View style={styles.inset}>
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
    return (
      <ScreenState
        kind="empty"
        title="No one has asked yet"
        message="When a buyer asks for your number or sends an enquiry, they appear here with theirs, so you can call back."
      />
    );
  };

  return (
    <>
      <FlatList
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        data={shown}
        keyExtractor={(lead) => lead.id}
        renderItem={({ item, index }) => (
          <View style={[styles.inset, { marginTop: gapAbove(item, shown[index - 1]) }]}>
            <LeadRow lead={item} onOpen={() => setOpenId(item.id)} />
          </View>
        )}
        ListHeaderComponentStyle={styles.header}
        ListHeaderComponent={
          <>
            <Stack.Screen options={{ title: 'Leads', headerShown: false }} />
            <ScreenHeader leading="back" title="Leads" />
            {user ? (
              <View style={styles.filter}>
                <LeadFilter selected={status} onSelect={(next) => setStatus(next ?? undefined)} />
              </View>
            ) : null}
            {leads.error && leads.data ? (
              <View style={styles.inset}>
                <RefreshError message={leads.error.message} onRetry={() => void leads.refetch()} />
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={empty}
        refreshControl={<RefreshControl {...refreshColors} refreshing={leads.isRefetching} onRefresh={() => void leads.refetch()} />}
      />
      <StatusBarCover />
      {open ? <LeadSheet key={open.id} lead={open} onClose={() => setOpenId(null)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  inset: { paddingHorizontal: pageEdge },
  header: { marginBottom: 32 },
  filter: { marginTop: 20 },
});
