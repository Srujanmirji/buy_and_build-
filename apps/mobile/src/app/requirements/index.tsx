import { router } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { RefreshError } from '@/features/estate/RefreshError';
import { MyRequirementCard } from '@/features/requirements/MyRequirementCard';
import { NotPosted } from '@/features/requirements/NotPosted';
import { RequirementsPage } from '@/features/requirements/RequirementsPage';
import { describeFailure, useMyRequirements } from '@/features/requirements/useRequirements';
import { Button } from '@/features/ui/Button';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StickyAction } from '@/features/ui/StickyAction';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const TITLE = 'My requirements';
/** How far the first card reaches up over the tinted header. */
const LIFT = 96;
const post = () => router.push('/requirements/form');

/**
 * My requirements: what the signed-in buyer has posted, open, closed or
 * removed, with the responses to each. Change, close, reopen and delete are
 * under each one; the open cap and every refusal are said in words.
 */
export default function MyRequirements() {
  const c = useColors();
  const { user } = useSession();
  const mine = useMyRequirements(user?.id ?? null);
  const list = mine.data;

  if (!list) {
    return (
      <RequirementsPage title={TITLE}>
        {mine.error ? (
          <LoadFailed
            error={mine.error}
            title="Couldn’t load your requirements"
            message={describeFailure(mine.error, 'Could not load your requirements.')}
            onRetry={() => void mine.refetch()}
          />
        ) : (
          <View style={styles.loading}>
            <LoadingSkeleton label="Loading your requirements" variant="row" />
          </View>
        )}
      </RequirementsPage>
    );
  }

  const refresh = (
    <RefreshControl
      {...refreshColors}
      refreshing={mine.isRefetching}
      onRefresh={() => void mine.refetch()}
    />
  );
  const [first, ...others] = list;
  if (!first) return <NotPosted refresh={refresh} />;

  // Words between the header and the first card need the room the card would cover.
  const lift = mine.error ? 0 : LIFT;

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <FlatList
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.page}
        data={others}
        keyExtractor={(requirement) => requirement.id}
        renderItem={({ item }) => (
          <View style={styles.next}>
            <MyRequirementCard requirement={item} all={list} isFirst={false} lift={0} />
          </View>
        )}
        ListHeaderComponent={
          <>
            <ScreenHeader tone="properties" leading="back" title={TITLE} overlap={lift} />
            {mine.error ? (
              <View style={styles.edges}>
                <RefreshError
                  message={describeFailure(mine.error, 'Could not refresh.')}
                  onRetry={() => void mine.refetch()}
                />
              </View>
            ) : null}
            {/* In the header, not the list, so that it can lie over the tint. */}
            <View style={[styles.edges, !lift && styles.apart]}>
              <MyRequirementCard
                key={first.id}
                requirement={first}
                all={list}
                isFirst
                lift={lift}
              />
            </View>
          </>
        }
        refreshControl={refresh}
      />
      <StatusBarCover tone="properties" />
      <StickyAction>
        <Button label="Post what you are looking for" icon="plus" onPress={post} />
      </StickyAction>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  edges: { paddingHorizontal: pageEdge },
  apart: { marginTop: 16 },
  loading: { paddingHorizontal: pageEdge, paddingTop: 24 },
  next: { paddingHorizontal: pageEdge, paddingTop: 16 },
});
