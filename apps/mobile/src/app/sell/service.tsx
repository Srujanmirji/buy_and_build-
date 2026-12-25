import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { EMPTY_DRAFT, ListingForm } from '@/features/trades/ListingForm';
import { BusinessListed } from '@/features/trades/BusinessListed';
import { WorkStrip } from '@/features/trades/WorkStrip';
import {
  buildBusiness,
  buildBusinessEdit,
  businessDraft,
  type BusinessDraft,
} from '@/features/trades/businessForm';
import { canEditBusiness } from '@/features/trades/myBusinesses';
import { PROVIDER_ALREADY_LISTED } from '@/features/trades/trades.client';
import { useEditBusiness, useListBusiness, useMyProviders } from '@/features/trades/useProviders';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { ApiError } from '@/lib/api';
import { useSession } from '@/lib/sessionContext';
import { pageEdge } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const messageOf = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause.message : fallback;

/** `/sell/service` lists a business; `/sell/service?code=…` changes one of yours. */
export default function ListService() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  return (
    <>
      <Stack.Screen
        options={{ title: code ? 'Edit your business' : 'List your business', headerShown: false }}
      />
      {code ? <EditBusiness code={code} /> : <NewBusiness />}
    </>
  );
}

/**
 * Lists a business in the trade directory. One business per person per trade: a
 * second in the same trade comes back naming the one that already exists.
 */
function NewBusiness() {
  const [listed, setListed] = useState<{ code: string; category: string } | null>(null);
  const list = useListBusiness();
  if (listed) return <BusinessListed {...listed} />;

  const submit = async (draft: BusinessDraft) => {
    const built = buildBusiness(draft);
    if (!built.ok) return built.error;
    try {
      const provider = await list.mutateAsync(built.request);
      setListed({ code: provider.listingCode, category: built.request.category });
      return null;
    } catch (cause) {
      // Already listing this trade is an answer, not a fault: the server's words name the listing.
      return cause instanceof ApiError && cause.code === PROVIDER_ALREADY_LISTED
        ? cause.message
        : messageOf(cause, 'Could not list your business.');
    }
  };

  return <ListingForm initial={EMPTY_DRAFT} isEdit={false} onSubmit={submit} />;
}

function EditBusiness({ code }: { code: string }) {
  const c = useColors();
  const { user, uncheckedReason } = useSession();
  const { data, error, refetch } = useMyProviders(user?.id ?? null);
  const edit = useEditBusiness();
  const business = data?.find((each) => each.listingCode === code);

  if (business && canEditBusiness(business.status)) {
    const submit = async (draft: BusinessDraft) => {
      const built = buildBusinessEdit(draft, business);
      if (!built.ok) return built.error;
      try {
        await edit.mutateAsync({ listingCode: code, changes: built.changes });
      } catch (cause) {
        return messageOf(cause, 'Could not save your changes.');
      }
      AccessibilityInfo.announceForAccessibility('Saved');
      router.back();
      return null;
    };
    return (
      <ListingForm
        key={code}
        initial={businessDraft(business)}
        isEdit
        onSubmit={submit}
        work={<WorkStrip business={business} />}
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScreenHeader leading="back" isPinned />
      {/* The sign-in could not be checked, so there is nobody to ask for. */}
      {uncheckedReason !== null ? (
        <SessionUnchecked />
      ) : error && !data ? (
        <LoadFailed
          error={error}
          title="Couldn’t load your business"
          tone="services"
          onRetry={() => void refetch()}
        />
      ) : !data ? (
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading your business" variant="row" />
        </View>
      ) : (
        <ScreenState
          kind="empty"
          tone="services"
          title="This cannot be changed"
          message="This business is not one you can edit now."
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loading: { padding: pageEdge },
});
