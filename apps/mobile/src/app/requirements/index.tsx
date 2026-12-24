import { router } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { RefreshError } from '@/features/estate/RefreshError';
import { MyRequirementCard } from '@/features/requirements/MyRequirementCard';
import { RequirementsPage } from '@/features/requirements/RequirementsPage';
import { describeFailure, useMyRequirements } from '@/features/requirements/useRequirements';
import { Button } from '@/features/ui/Button';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StickyAction } from '@/features/ui/StickyAction';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const TITLE = 'My requirements';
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

  if (!list || list.length === 0) {
    return (
      <RequirementsPage title={TITLE}>
        {list ? (
          <ScreenState
            kind="empty"
            title="You have not posted a requirement"
            message="Describe the home you want once, and approved agents, builders and owners answer you here."
            action={{ label: 'Post what you are looking for', onPress: post }}
          />
        ) : mine.error ? (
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

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <FlatList
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.page}
        data={list}
        keyExtractor={(requirement) => requirement.id}
        renderItem={({ item, index }) => (
          <View style={index === 0 ? styles.first : styles.next}>
            <MyRequirementCard requirement={item} all={list} />
          </View>
        )}
        ListHeaderComponent={
          <>
            <ScreenHeader leading="back" title={TITLE} />
            {mine.error ? (
              <View style={styles.edges}>
                <RefreshError message={describeFailure(mine.error, 'Could not refresh.')} onRetry={() => void mine.refetch()} />
              </View>
            ) : null}
          </>
        }
        refreshControl={<RefreshControl {...refreshColors} refreshing={mine.isRefetching} onRefresh={() => void mine.refetch()} />}
      />
      <StatusBarCover />
      <StickyAction>
        <Button label="Post what you are looking for" onPress={post} />
      </StickyAction>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  edges: { paddingHorizontal: pageEdge },
  loading: { paddingHorizontal: pageEdge, paddingTop: 28 },
  first: { paddingHorizontal: pageEdge, paddingTop: 28 },
  next: { paddingHorizontal: pageEdge, paddingTop: 48 },
});
