import { useState, type ReactNode } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { SavedSearch } from '@buybuild/contracts/types';
import { ListingCardSkeleton } from '@/features/estate/ListingCardSkeleton';
import { SavedGuest } from '@/features/estate/SavedGuest';
import { SavedHomes, type HeldHome } from '@/features/estate/SavedHomes';
import { SavedSearches } from '@/features/estate/SavedSearches';
import { savedRows } from '@/features/estate/listingPage';
import { useSavedSearches } from '@/features/estate/useSavedSearches';
import { useShortlist } from '@/features/estate/useShortlist';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { Segmented } from '@/features/ui/Segmented';
import { useSession } from '@/lib/sessionContext';
import { pageEdge } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

type Part = 'homes' | 'searches';

/**
 * The Saved tab: saved homes and saved searches. Which part is open lives in
 * the URL (`/saved?show=searches`). Saving needs an account, browsing doesn't,
 * so signed out it asks rather than redirecting (App Review 5.1.1(v)).
 */
export default function Saved() {
  const tabSpace = useTabBarSpace();
  const { user, isRestoring, uncheckedReason } = useSession();
  const { show } = useLocalSearchParams<{ show?: string }>();
  const shortlist = useShortlist();
  const searches = useSavedSearches(user?.id ?? null);
  const [held, setHeld] = useState<SavedSearch | null>(null);
  const [heldHome, setHeldHome] = useState<HeldHome | null>(null);
  const part: Part = show === 'searches' ? 'searches' : 'homes';

  if (isRestoring) {
    return (
      <SavedPage>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.waiting, { paddingBottom: PAGE_END + tabSpace }]}
        >
          <ListingCardSkeleton label="Checking your sign-in" />
        </ScrollView>
      </SavedPage>
    );
  }

  if (uncheckedReason !== null) {
    return (
      <SavedPage>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.unchecked, { paddingBottom: PAGE_END + tabSpace }]}
        >
          <SessionUnchecked />
        </ScrollView>
      </SavedPage>
    );
  }

  const count = (total: number | undefined) => (total ? ` ${total}` : '');
  const parts = (
    <Segmented<Part>
      options={[
        {
          id: 'homes',
          label: `Homes${count(savedRows(shortlist.query.data, heldHome?.id).length)}`,
        },
        {
          id: 'searches',
          label: `Searches${count(searches.data?.filter((search) => search.id !== held?.id).length)}`,
        },
      ]}
      selected={part}
      onSelect={(next) => router.setParams({ show: next })}
      accessibilityLabel="Show saved"
    />
  );
  return (
    <SavedPage parts={parts}>
      {!user ? (
        <SavedGuest />
      ) : part === 'homes' ? (
        <SavedHomes held={heldHome} onHold={setHeldHome} />
      ) : (
        <SavedSearches held={held} onHold={setHeld} />
      )}
    </SavedPage>
  );
}

/** The title and the switch stay put while a list scrolls, so Undo is always in view under them. */
function SavedPage({ parts, children }: { parts?: ReactNode; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.page, { backgroundColor: c.surface }]}>
      <Stack.Screen options={{ title: 'Saved', headerShown: false }} />
      <ScreenHeader title="Saved" isLargeTitle isPinned>
        {parts}
      </ScreenHeader>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  waiting: { flexGrow: 1, paddingTop: 20, paddingHorizontal: pageEdge },
  unchecked: { flexGrow: 1 },
});
