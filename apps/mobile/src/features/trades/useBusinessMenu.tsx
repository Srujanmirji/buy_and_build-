import { useState } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, Alert } from 'react-native';
import type { OwnProvider } from '@buybuild/contracts/types';
import { useBlockedGate } from '@/features/account/BlockedSheet';
import {
  businessPages,
  chooseBusinessAction,
  type BusinessAction,
  type BusinessPage,
} from './myBusinesses';
import { UnlistSheet } from './UnlistSheet';
import { useBusinessAction } from './useProviders';

/**
 * Pause, resume and unlist for one business. Unlisting asks in the drawn sheet,
 * which stays until the server has answered; `sheet` goes anywhere in the
 * caller's tree.
 */
export function useBusinessMenu(business: OwnProvider) {
  const action = useBusinessAction();
  const gate = useBlockedGate();
  const [unlist, setUnlist] = useState<(() => void) | null>(null);
  const [failure, setFailure] = useState('');

  const run = (chosen: BusinessAction) =>
    gate.stop()
      ? undefined
      : chooseBusinessAction(chosen, business, {
          // The question has a button to press; a refusal has none.
          alert: (title, message, buttons) => {
            const go = buttons?.find((button) => button.style !== 'cancel')?.onPress;
            if (go) {
              setFailure('');
              setUnlist(() => go);
            } else if (chosen === 'unlist') {
              // Said in the sheet, which is still up. A screen reader needs telling.
              setFailure(message ?? title);
              AccessibilityInfo.announceForAccessibility(message ?? title);
            } else Alert.alert(title, message);
          },
          announce: (message) => AccessibilityInfo.announceForAccessibility(message),
          change: async (next) => {
            setFailure('');
            await action.mutateAsync({ listingCode: business.listingCode, action: next });
            setUnlist(null);
          },
        });

  const sheet = (
    <>
      {gate.sheet}
      <UnlistSheet
        business={business}
        isVisible={unlist !== null}
        onClose={() => {
          if (!action.isPending) setUnlist(null);
        }}
        onUnlist={() => unlist?.()}
        isBusy={action.isPending}
        error={failure}
      />
    </>
  );

  const open = (page: BusinessPage) => router.push(`/sell/${page}/${business.listingCode}`);

  return { run, sheet, isBusy: action.isPending, pages: businessPages(business.status), open };
}
