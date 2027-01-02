import { useCallback, useEffect, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import type { PublicProvider } from '@buybuild/contracts/types';
import { BlockedPage } from '@/features/account/BlockedPage';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { useProfile } from '@/features/account/useProfile';
import { usePush } from '@/features/notifications/PushProvider';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { EMPTY_DRAFT, ListingForm } from '@/features/trades/ListingForm';
import { BusinessListed } from '@/features/trades/BusinessListed';
import {
  buildBusiness,
  buildBusinessEdit,
  businessDraft,
  type BusinessDraft,
} from '@/features/trades/businessForm';
import { listingDraft } from '@/features/trades/listingDraft';
import { OwnedBusiness } from '@/features/trades/OwnedBusiness';
import { PROVIDER_ALREADY_LISTED } from '@/features/trades/trades.client';
import { useEditBusiness, useListBusiness } from '@/features/trades/useProviders';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ApiError } from '@/lib/api';
import { useSession } from '@/lib/sessionContext';
import { pageEdge } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The longest a new form waits for the account's place. On a weak signal it opens without it. */
const PLACE_WAIT_MS = 3000;

const messageOf = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause.message : fallback;

/** `/sell/service` lists a business; `/sell/service?code=…` changes one of yours. */
export default function ListService() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const block = useAccountBlock();
  const { isRestoring, uncheckedReason } = useSession();
  const c = useColors();
  if (block) return <BlockedPage block={block} leading="close" />;
  return (
    <>
      <Stack.Screen
        options={{ title: code ? 'Edit your business' : 'List your business', headerShown: false }}
      />
      {code ? (
        <EditBusiness code={code} />
      ) : // A new listing takes its starting words once, so it waits to know whose they are.
      isRestoring ? null : uncheckedReason !== null ? (
        <View style={[styles.screen, { backgroundColor: c.surface }]}>
          <ScreenHeader leading="close" />
          <SessionUnchecked />
        </View>
      ) : (
        <NewBusiness />
      )}
    </>
  );
}

/**
 * Lists a business in the trade directory. One business per person per trade: a
 * second in the same trade comes back naming the one that already exists.
 */
function NewBusiness() {
  const [listed, setListed] = useState<PublicProvider | null>(null);
  const list = useListBusiness();
  const { offer: offerPush } = usePush();
  const userId = useSession().user?.id;
  const c = useColors();
  // City and pincode start as the account's, so they are not asked twice. A request is
  // waited for only while there is neither to start from, as just after About you.
  const profile = useProfile(userId ?? null);
  const [isWaitOver, setWaitOver] = useState(false);
  useEffect(() => {
    const wait = setTimeout(() => setWaitOver(true), PLACE_WAIT_MS);
    return () => clearTimeout(wait);
  }, []);
  const isProfileLoading =
    !isWaitOver && profile.isFetching && !profile.data?.city && !profile.data?.pincode;
  const city = profile.data?.city ?? '';
  const pincode = profile.data?.pincode ?? '';
  // Undefined until the phone has said what it kept: the form takes its starting words once.
  // A form already open with nobody signed in stays: swapping it later would drop what was typed.
  const [start, setStart] = useState(
    userId === undefined ? { initial: EMPTY_DRAFT, blank: EMPTY_DRAFT } : undefined,
  );
  useEffect(() => {
    if (userId === undefined || isProfileLoading) return;
    let isOpen = true;
    void listingDraft
      .read(userId)
      .catch(() => null)
      .then((draft) => {
        const blank = { ...EMPTY_DRAFT, city, pincode };
        if (isOpen) setStart((current) => current ?? { initial: draft ?? blank, blank });
      });
    return () => {
      isOpen = false;
    };
  }, [userId, isProfileLoading, city, pincode]);
  // A phone that cannot keep it still sends it.
  const keep = useCallback(
    (draft: BusinessDraft) => {
      if (userId !== undefined) void listingDraft.save(userId, draft).catch(() => undefined);
    },
    [userId],
  );
  const drop = () => void listingDraft.clear().catch(() => undefined);
  if (listed) return <BusinessListed business={listed} />;
  // Waiting can take a request, so the page can still be closed.
  if (!start) {
    return (
      <View style={[styles.screen, { backgroundColor: c.surface }]}>
        <ScreenHeader leading="close" />
        {isProfileLoading ? (
          <View style={styles.loading}>
            <LoadingSkeleton label="Loading your details" variant="row" />
          </View>
        ) : null}
      </View>
    );
  }

  const submit = async (draft: BusinessDraft) => {
    const built = buildBusiness(draft);
    if (!built.ok) return { message: built.error, field: built.field };
    try {
      const sent = await list.mutateAsync(built.request);
      drop();
      setListed(sent);
      offerPush();
      return null;
    } catch (cause) {
      // Already listing this trade is an answer, not a fault: the server's words name the listing.
      const isListed = cause instanceof ApiError && cause.code === PROVIDER_ALREADY_LISTED;
      return {
        message: isListed ? cause.message : messageOf(cause, 'Could not list your business.'),
      };
    }
  };

  return (
    <ListingForm
      initial={start.initial}
      blank={start.blank}
      isEdit={false}
      onSubmit={submit}
      onChange={keep}
      onDiscard={drop}
    />
  );
}

function EditBusiness({ code }: { code: string }) {
  const edit = useEditBusiness();
  return (
    <OwnedBusiness code={code} title="Edit your business">
      {(business) => {
        const submit = async (draft: BusinessDraft) => {
          const built = buildBusinessEdit(draft, business);
          if (!built.ok) return { message: built.error, field: built.field };
          try {
            await edit.mutateAsync({ listingCode: code, changes: built.changes });
          } catch (cause) {
            return { message: messageOf(cause, 'Could not save your changes.') };
          }
          AccessibilityInfo.announceForAccessibility('Saved');
          return null;
        };
        return (
          <ListingForm
            key={code}
            initial={businessDraft(business)}
            isEdit
            onSubmit={submit}
            onDone={() => router.back()}
          />
        );
      }}
    </OwnedBusiness>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loading: { padding: pageEdge },
});
