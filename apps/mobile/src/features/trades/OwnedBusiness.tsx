import type { ReactNode } from 'react';
import { Stack, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { OwnProvider } from '@buybuild/contracts/types';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { useSession } from '@/lib/sessionContext';
import { pageEdge } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { canEditBusiness } from './myBusinesses';
import { useMyProviders } from './useProviders';

/** Back to where the person came from; a link opened cold goes to Your business. */
export const backToBusiness = () =>
  router.canGoBack() ? router.back() : router.replace('/sell/business');

interface OwnedBusinessProps {
  /** The listing code in the address. */
  code: string;
  /** What the phone calls the page. */
  title: string;
  children: (business: OwnProvider) => ReactNode;
}

/**
 * A page about one of your own businesses, once it is known to be yours and
 * still open to changes; until then, what stands there while it loads or fails.
 */
export function OwnedBusiness({ code, title, children }: OwnedBusinessProps) {
  const c = useColors();
  const { user, uncheckedReason } = useSession();
  const { data, error, refetch } = useMyProviders(user?.id ?? null);
  const business = data?.find((each) => each.listingCode === code);
  const screen = <Stack.Screen options={{ headerShown: false, title }} />;

  if (business && canEditBusiness(business.status)) {
    return (
      <>
        {screen}
        {children(business)}
      </>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      {screen}
      <ScreenHeader leading="back" onLeading={backToBusiness} isPinned />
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
          title="Not one of your businesses"
          message="It is unlisted, or it belongs to another account."
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loading: { padding: pageEdge },
});
