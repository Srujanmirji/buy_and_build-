import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo } from 'react-native';
import type { PublicProvider } from '@buybuild/contracts/types';
import { BlockedPage } from '@/features/account/BlockedPage';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { usePush } from '@/features/notifications/PushProvider';
import { EMPTY_DRAFT, ListingForm } from '@/features/trades/ListingForm';
import { BusinessListed } from '@/features/trades/BusinessListed';
import {
  buildBusiness,
  buildBusinessEdit,
  businessDraft,
  type BusinessDraft,
} from '@/features/trades/businessForm';
import { OwnedBusiness } from '@/features/trades/OwnedBusiness';
import { PROVIDER_ALREADY_LISTED } from '@/features/trades/trades.client';
import { useEditBusiness, useListBusiness } from '@/features/trades/useProviders';
import { ApiError } from '@/lib/api';

const messageOf = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause.message : fallback;

/** `/sell/service` lists a business; `/sell/service?code=…` changes one of yours. */
export default function ListService() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const block = useAccountBlock();
  if (block) return <BlockedPage block={block} leading="close" />;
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
  const [listed, setListed] = useState<PublicProvider | null>(null);
  const list = useListBusiness();
  const { offer: offerPush } = usePush();
  if (listed) return <BusinessListed business={listed} />;

  const submit = async (draft: BusinessDraft) => {
    const built = buildBusiness(draft);
    if (!built.ok) return built.error;
    try {
      setListed(await list.mutateAsync(built.request));
      offerPush();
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
  const edit = useEditBusiness();
  return (
    <OwnedBusiness code={code} title="Edit your business">
      {(business) => {
        const submit = async (draft: BusinessDraft) => {
          const built = buildBusinessEdit(draft, business);
          if (!built.ok) return built.error;
          try {
            await edit.mutateAsync({ listingCode: code, changes: built.changes });
          } catch (cause) {
            return messageOf(cause, 'Could not save your changes.');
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
