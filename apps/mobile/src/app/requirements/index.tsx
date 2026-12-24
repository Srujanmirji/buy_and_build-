import { router } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { RefreshError } from '@/features/estate/RefreshError';
import { MyRequirementCard } from '@/features/requirements/MyRequirementCard';
import { describeFailure, useMyRequirements } from '@/features/requirements/useRequirements';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenState } from '@/features/ui/ScreenState';
import { useSession } from '@/lib/sessionContext';
import { refreshColors } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/**
 * My requirements: what the signed-in buyer has posted, open, closed or
 * removed, with the responses to each. Post, change, close, reopen and delete
 * are on the cards; the open cap and every refusal are said in words.
 */
export default function MyRequirements() {
  const c = useColors();
  const { user } = useSession();
  const mine = useMyRequirements(user?.id ?? null);
  const post = () => router.push('/requirements/form');

  const empty = () => {
    if (mine.isPending) return <LoadingSkeleton label="Loading your requirements" variant="row" />;
    if (mine.error) {
      return (
        <ScreenState
          kind="error"
          title="Couldn’t load your requirements"
          message={describeFailure(mine.error, 'Could not load your requirements.')}
          action={{ label: 'Try again', onPress: () => void mine.refetch() }}
        />
      );
    }
    return (
      <ScreenState
        kind="empty"
        title="You have not posted a requirement"
        message="Describe the home you want once, and approved agents, builders and owners answer you here."
        action={{ label: 'Post what you are looking for', onPress: post }}
      />
    );
  };

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: c.page }}
      contentContainerStyle={styles.page}
      data={mine.data ?? []}
      keyExtractor={(requirement) => requirement.id}
      renderItem={({ item }) => <MyRequirementCard requirement={item} all={mine.data ?? []} />}
      ItemSeparatorComponent={Gap}
      ListHeaderComponent={
        mine.data && mine.data.length > 0 ? (
          <View style={styles.header}>
            <Button label="Post what you are looking for" onPress={post} />
            {mine.error ? <RefreshError message={describeFailure(mine.error, 'Could not refresh.')} onRetry={() => void mine.refetch()} /> : null}
          </View>
        ) : null
      }
      ListEmptyComponent={empty}
      refreshControl={<RefreshControl {...refreshColors} refreshing={mine.isRefetching} onRefresh={() => void mine.refetch()} />}
    />
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 20, paddingBottom: 40 },
  header: { marginBottom: 16, gap: 8 },
  gap: { height: 12 },
});
