import { router, Stack } from 'expo-router';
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
import { Icon } from '@/features/ui/Icon';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { isThisWeek } from '@/lib/dayWords';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, radius, refreshColors, textStyles } from '@/lib/theme';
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
      right={
        <HeaderButton
          icon="search"
          label="Search services"
          onPress={() => router.push('/services/search')}
        />
      }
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
          style={{ backgroundColor: c.surface }}
          contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
          refreshControl={user ? refreshControl : undefined}
        >
          {state()}
        </ScrollView>
        <StatusBarCover />
      </>
    );
  }

  return (
    <>
      {screen}
      <SectionList
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.surface }}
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
            <View style={[styles.top, sides]}>
              {error ? (
                <RefreshError message={error.message} onRetry={() => void refetch()} />
              ) : null}
              <View style={[styles.private, { backgroundColor: c.tint }]}>
                <Icon name="lock" size={22} color={c.ink} />
                <View style={styles.half}>
                  <Text style={[textStyles.rowTitle, { color: c.ink }]}>
                    Your name stays private
                  </Text>
                  <Text style={[textStyles.note, { color: c.ink }]}>
                    A business sees that someone is interested, never who.
                  </Text>
                </View>
              </View>
            </View>
          </>
        }
        ListFooterComponent={
          <View style={[styles.foot, sides]}>
            <SectionTitle title="Ready to talk?" />
            <View style={[styles.private, { backgroundColor: c.tint }]}>
              <Icon name="phone" size={22} color={c.ink} />
              <View style={styles.half}>
                <Text style={[textStyles.rowTitle, { color: c.ink }]}>You make the first call</Text>
                <Text style={[textStyles.note, { color: c.ink }]}>
                  Sending interest does not share your number. Open a business to call.
                </Text>
              </View>
            </View>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text
            style={[
              textStyles.titleSmall,
              sides,
              styles.section,
              { color: c.ink },
            ]}
            accessibilityRole="header"
          >
            {section.title}
          </Text>
        )}
        ItemSeparatorComponent={Gap}
        renderItem={({ item, section, index }) => (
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
                {/* Keeps a lone card at half width; the padding matches the card. */}
                {item.length < perRow ? <View style={styles.half} /> : null}
              </>
            ) : (
              item.map((interest) => (
                <View key={interest.listingCode} style={styles.half}>
                  <EarlierRow
                    interest={interest}
                    now={now}
                    isFirst={index === 0}
                    isLast={index === section.data.length - 1}
                  />
                </View>
              ))
            )}
          </View>
        )}
        refreshControl={refreshControl}
      />
      <StatusBarCover />
    </>
  );
}

/** Only between the cards: the rows under Earlier touch, as one card. */
function Gap({ section }: { section: { title: string } }) {
  return section.title === 'This week' ? <View style={styles.gap} /> : null;
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  loading: { paddingTop: 24 },
  top: { paddingTop: 12, gap: 12 },
  private: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  foot: { paddingTop: 20, gap: 12 },
  section: { paddingTop: 20, paddingBottom: 12 },
  cards: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, paddingHorizontal: 8 },
  gap: { height: 12 },
});
