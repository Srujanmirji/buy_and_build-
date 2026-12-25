import { Stack } from 'expo-router';
import {
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RefreshError } from '@/features/estate/RefreshError';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { EarlierRow, WeekCard, type MyInterest } from '@/features/trades/InterestCards';
import { InterestsEmpty, InterestsGuest } from '@/features/trades/InterestsDoors';
import { useMyInterests } from '@/features/trades/useInterests';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { isThisWeek } from '@/lib/dayWords';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** This week's stand `perRow` to a row; older ones one to a row. */
function sectionsOf(interests: readonly MyInterest[], now: Date, perRow: number) {
  const week = interests.filter((interest) => isThisWeek(interest.createdAt, now));
  const earlier = interests.filter((interest) => !isThisWeek(interest.createdAt, now));
  const pairs: MyInterest[][] = [];
  for (let index = 0; index < week.length; index += perRow) {
    pairs.push(week.slice(index, index + perRow));
  }
  return [
    { title: 'This week', data: pairs },
    { title: 'Earlier', data: earlier.map((interest) => [interest]) },
  ].filter((section) => section.data.length > 0);
}

/**
 * The businesses this person tapped "I'm interested" on. The list is on the
 * account and browsing is not, so signed out the tab asks rather than redirecting.
 * `leading` is for the copy in the Account stack, which does send a guest to sign in.
 */
export function InterestsPage({ leading }: { leading?: 'back' }) {
  const tabSpace = useTabBarSpace();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const { user, isRestoring, uncheckedReason } = useSession();
  const { data, error, refetch, isRefetching } = useMyInterests(user?.id ?? null);
  const now = new Date();
  const { width, fontScale } = useWindowDimensions();
  // Two across has no room for its words on the smallest phones or with very large text.
  const perRow = width < 340 || fontScale > 1.3 ? 1 : 2;
  const sections = sectionsOf(data ?? [], now, perRow);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const refreshControl = (
    <RefreshControl {...refreshColors} refreshing={isRefetching} onRefresh={() => void refetch()} />
  );
  const header = (
    <ScreenHeader
      leading={leading}
      title="Interests"
      top={12}
      subtitle="They see that someone is interested, never who."
      tone="services"
    />
  );
  const screen = <Stack.Screen options={{ headerShown: false, title: 'Interests' }} />;

  const state = () => {
    if (uncheckedReason !== null) {
      return (
        <>
          {header}
          <SessionUnchecked />
        </>
      );
    }
    if (!isRestoring && !user) return <InterestsGuest />;
    if (error) {
      return (
        <>
          {header}
          <LoadFailed
            error={error}
            title="Couldn’t load your interests"
            tone="services"
            onRetry={() => void refetch()}
          />
        </>
      );
    }
    if (!data) {
      return (
        <>
          {header}
          <View style={[styles.loading, sides]}>
            <LoadingSkeleton label="Loading your interests" variant="row" />
          </View>
        </>
      );
    }
    return <InterestsEmpty hasBack={leading === 'back'} />;
  };

  if (sections.length === 0) {
    return (
      <>
        {screen}
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          style={{ backgroundColor: c.page }}
          contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
          refreshControl={user ? refreshControl : undefined}
        >
          {state()}
        </ScrollView>
        {/* The empty board opens on a photo, which has its own fade under the clock. */}
        {data && data.length === 0 ? null : <StatusBarCover tone="services" />}
      </>
    );
  }

  return (
    <>
      {screen}
      <SectionList
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        sections={sections}
        stickySectionHeadersEnabled={false}
        // One person can ask one business for several services.
        keyExtractor={(row) =>
          row.map((interest) => `${interest.listingCode} ${interest.service}`).join()
        }
        ListHeaderComponent={
          <>
            {header}
            {error ? (
              <View style={sides}>
                <RefreshError message={error.message} onRetry={() => void refetch()} />
              </View>
            ) : null}
          </>
        }
        renderSectionHeader={({ section }) => (
          <Text
            style={[
              textStyles.titleSmall,
              sides,
              section === sections[0] ? styles.first : styles.next,
              { color: c.ink },
            ]}
            accessibilityRole="header"
          >
            {section.title}
          </Text>
        )}
        ItemSeparatorComponent={Gap}
        renderItem={({ item, section }) => (
          <View style={[styles.cards, sides]}>
            {section.title === 'This week' ? (
              <>
                {item.map((interest) => (
                  <WeekCard
                    key={`${interest.listingCode} ${interest.service}`}
                    interest={interest}
                    now={now}
                  />
                ))}
                {/* Keeps a lone card at half width. */}
                {item.length < perRow ? <View style={styles.half} /> : null}
              </>
            ) : (
              item.map((interest) => (
                <View key={interest.listingCode} style={styles.half}>
                  <EarlierRow interest={interest} now={now} />
                </View>
              ))
            )}
          </View>
        )}
        refreshControl={refreshControl}
      />
      <StatusBarCover tone="services" />
    </>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  loading: { paddingTop: 24 },
  first: { paddingTop: 24, paddingBottom: 12 },
  next: { paddingTop: 32, paddingBottom: 12 },
  cards: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  gap: { height: 12 },
});
