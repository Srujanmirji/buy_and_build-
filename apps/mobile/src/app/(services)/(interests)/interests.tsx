import { Stack, router } from 'expo-router';
import { RefreshControl, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import { RefreshError } from '@/features/estate/RefreshError';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { tradePhoto } from '@/features/trades/tradePhotos';
import { useMyInterests } from '@/features/trades/useInterests';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { MediaRow } from '@/features/ui/MediaRow';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { dayWords, isThisWeek } from '@/lib/dayWords';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const header = (
  <>
    <Stack.Screen options={{ headerShown: false, title: 'Interests' }} />
    <ScreenHeader title="Interests" subtitle="They see that someone is interested, never who." />
  </>
);

/**
 * The businesses this person tapped "I'm interested" on. The list is on the
 * account and browsing is not, so signed out it asks rather than redirecting.
 */
export default function Interests() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { user, isRestoring, uncheckedReason } = useSession();
  const { data, error, refetch, isRefetching } = useMyInterests(user?.id ?? null);
  const now = new Date();
  const interests = data ?? [];
  const sections = [
    { title: 'This week', data: interests.filter((interest) => isThisWeek(interest.createdAt, now)) },
    { title: 'Earlier', data: interests.filter((interest) => !isThisWeek(interest.createdAt, now)) },
  ].filter((section) => section.data.length > 0);

  const state = () => {
    if (uncheckedReason !== null) return <SessionUnchecked />;
    if (!isRestoring && !user) {
      return (
        <ScreenState
          kind="empty"
          title="Sign in to see your interests"
          message="The businesses you show interest in are kept on your account."
          action={{ label: 'Sign in', onPress: () => router.push('/auth?next=%2Finterests') }}
        />
      );
    }
    if (error) return <LoadFailed error={error} title="Couldn’t load your interests" onRetry={() => void refetch()} />;
    if (!data) {
      return (
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading your interests" variant="row" />
        </View>
      );
    }
    return (
      <ScreenState
        kind="empty"
        title="No interests yet"
        message="Tap “I'm interested” on a business, and it is kept here."
        action={{ label: 'Find a business', onPress: () => router.navigate('/services/search') }}
      />
    );
  };

  if (sections.length === 0) {
    return (
      <>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          style={{ backgroundColor: c.page }}
          contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
          refreshControl={
            user ? <RefreshControl {...refreshColors} refreshing={isRefetching} onRefresh={() => void refetch()} /> : undefined
          }
        >
          {header}
          {state()}
        </ScrollView>
        <StatusBarCover />
      </>
    );
  }

  return (
    <>
      <SectionList
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        sections={sections}
        stickySectionHeadersEnabled={false}
        // One person can ask one business for several services.
        keyExtractor={(interest) => `${interest.listingCode} ${interest.service}`}
        ListHeaderComponent={
          <>
            {header}
            {error ? (
              <View style={styles.edges}>
                <RefreshError message={error.message} onRetry={() => void refetch()} />
              </View>
            ) : null}
          </>
        }
        renderSectionHeader={({ section }) => (
          <Text
            style={[textStyles.label, styles.edges, section === sections[0] ? styles.first : styles.next, { color: c.muted }]}
            accessibilityRole="header"
          >
            {section.title}
          </Text>
        )}
        ItemSeparatorComponent={Gap}
        renderItem={({ item }) => (
          <View style={styles.edges}>
            <MediaRow
              photo={tradePhoto(item.category, 'interest')}
              title={item.businessName}
              detail={item.service}
              caption={dayWords(item.createdAt, now)}
              onPress={() => router.push(`/services/${item.listingCode}`)}
            />
          </View>
        )}
        refreshControl={<RefreshControl {...refreshColors} refreshing={isRefetching} onRefresh={() => void refetch()} />}
      />
      <StatusBarCover />
    </>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  edges: { paddingHorizontal: pageEdge },
  loading: { paddingHorizontal: pageEdge, paddingTop: 36 },
  first: { marginTop: 36, marginBottom: 16 },
  next: { marginTop: 44, marginBottom: 16 },
  gap: { height: 24 },
});
