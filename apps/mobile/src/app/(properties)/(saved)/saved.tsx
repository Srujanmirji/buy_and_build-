import type { ReactNode } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ListingCardSkeleton } from '@/features/estate/ListingCardSkeleton';
import { ListingsMessage } from '@/features/estate/ListingsMessage';
import { SavedHomes } from '@/features/estate/SavedHomes';
import { SavedSearches } from '@/features/estate/SavedSearches';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { Segmented } from '@/features/ui/Segmented';
import { useSession } from '@/lib/sessionContext';
import { pageEdge } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

type Part = 'homes' | 'searches';

const PARTS: readonly { id: Part; label: string }[] = [
  { id: 'homes', label: 'Homes' },
  { id: 'searches', label: 'Searches' },
];

/**
 * The Saved tab: saved homes and saved searches. Which part is open lives in
 * the URL (`/saved?show=searches`). Saving needs an account, browsing doesn't,
 * so signed out it asks rather than redirecting (App Review 5.1.1(v)).
 */
export default function Saved() {
  const tabSpace = useTabBarSpace();
  const { user, isRestoring, uncheckedReason } = useSession();
  const { show } = useLocalSearchParams<{ show?: string }>();
  const part: Part = show === 'searches' ? 'searches' : 'homes';

  if (isRestoring) {
    return (
      <SavedPage>
        <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[styles.waiting, { paddingBottom: PAGE_END + tabSpace }]}>
          <ListingCardSkeleton label="Checking your sign-in" photoHeight={440} />
        </ScrollView>
      </SavedPage>
    );
  }

  if (uncheckedReason !== null) {
    return (
      <SavedPage>
        <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[styles.unchecked, { paddingBottom: PAGE_END + tabSpace }]}>
          <SessionUnchecked />
        </ScrollView>
      </SavedPage>
    );
  }

  if (!user) {
    return (
      <SavedPage>
        <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[styles.waiting, { paddingBottom: PAGE_END + tabSpace }]}>
          <ListingsMessage
            top={SIGNED_OUT_TOP}
            icon="heart"
            title="Sign in to see what you saved"
            message="Saved homes and searches live on your account, so they are the same here and on the website."
            action={{ label: 'Sign in', onPress: () => router.push('/auth?next=%2Fsaved') }}
          />
        </ScrollView>
      </SavedPage>
    );
  }

  return (
    <SavedPage>
      <View style={styles.parts}>
        <Segmented<Part>
          options={PARTS}
          selected={part}
          onSelect={(next) => router.setParams({ show: next })}
          accessibilityLabel="Show saved"
        />
      </View>
      {part === 'homes' ? <SavedHomes /> : <SavedSearches />}
    </SavedPage>
  );
}

/** The title and the switch stay put while a list scrolls, so Undo is always in view under them. */
function SavedPage({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.page, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ title: 'Saved', headerShown: false }} />
      <ScreenHeader title="Saved" isPinned />
      {children}
    </View>
  );
}

const SIGNED_OUT_TOP = 176;

const styles = StyleSheet.create({
  page: { flex: 1 },
  // The design centres the title in a 48 high row: 7 under it, then the 12 drawn.
  parts: { paddingTop: 12, paddingHorizontal: pageEdge },
  waiting: { flexGrow: 1, paddingTop: 12, paddingHorizontal: pageEdge },
  unchecked: { flexGrow: 1 },
});
