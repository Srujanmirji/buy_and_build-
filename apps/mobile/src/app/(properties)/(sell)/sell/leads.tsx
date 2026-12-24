import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { asLeadStatus, LEAD_STATUSES } from '@/features/estate/myListings';
import { RefreshError } from '@/features/estate/RefreshError';
import { LeadRow } from '@/features/reveals/LeadRow';
import { LeadSheet } from '@/features/reveals/LeadSheet';
import { useReceivedReveals } from '@/features/reveals/useReveals';
import { Chip } from '@/features/ui/Chip';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { useSession } from '@/lib/sessionContext';
import { refreshColors } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/**
 * Leads (screen 11), pushed from See all on Sell: buyers who revealed the
 * owner's number or sent an enquiry, newest first (the latest 500). Status chips filter, and the
 * filter lives in the URL (`/sell/leads?status=new`). Tapping a lead opens
 * its sheet: Call, status and a private note.
 */
export default function Leads() {
  const c = useColors();
  const { user } = useSession();
  const params = useLocalSearchParams<{ status?: string }>();
  const status = asLeadStatus(params.status);
  const leads = useReceivedReveals(user?.id ?? null);
  const [openId, setOpenId] = useState<string | null>(null);
  const items = leads.data?.items ?? [];
  const shown = status ? items.filter((lead) => lead.status === status) : items;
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
    if (leads.isPending) return <LoadingSkeleton label="Loading leads" variant="row" />;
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
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={styles.page}
        data={shown}
        keyExtractor={(lead) => lead.id}
        renderItem={({ item }) => <LeadRow lead={item} onOpen={() => setOpenId(item.id)} />}
        ItemSeparatorComponent={Gap}
        ListHeaderComponent={
          <View style={styles.header}>
            <Stack.Screen options={{ title: 'Leads' }} />
            {/* Scrolls sideways rather than wrapping, so the chips stay one row at large text. */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip label="All" isSelected={status === null} onPress={() => setStatus(undefined)} />
              {LEAD_STATUSES.map((entry) => (
                <Chip key={entry.id} label={entry.label} isSelected={status === entry.id} onPress={() => setStatus(entry.id)} />
              ))}
            </ScrollView>
            {leads.error && leads.data ? (
              <RefreshError message={leads.error.message} onRetry={() => void leads.refetch()} />
            ) : null}
          </View>
        }
        ListEmptyComponent={empty}
        refreshControl={<RefreshControl {...refreshColors} refreshing={leads.isRefetching} onRefresh={() => void leads.refetch()} />}
      />
      {open ? <LeadSheet key={open.id} lead={open} onClose={() => setOpenId(null)} /> : null}
    </>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 20, paddingBottom: 40 },
  header: { marginBottom: 16 },
  chips: { gap: 8 },
  gap: { height: 12 },
});
