import { router } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { RefreshError } from '@/features/estate/RefreshError';
import { MyRequirementCard } from '@/features/requirements/MyRequirementCard';
import { NotPosted } from '@/features/requirements/NotPosted';
import { MAX_OPEN_REQUIREMENTS } from '@/features/requirements/requirementForm';
import { openCount } from '@/features/requirements/requirementState';
import { RequirementsPage } from '@/features/requirements/RequirementsPage';
import { describeFailure, useMyRequirements } from '@/features/requirements/useRequirements';
import { Button } from '@/features/ui/Button';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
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
  if (list.length === 0) return <NotPosted refresh={refresh} />;

  const groups = [
    { heading: 'Open', items: list.filter(({ status }) => status === 'open') },
    { heading: 'Closed', items: list.filter(({ status }) => status === 'closed') },
    { heading: 'Removed', items: list.filter(({ status }) => status === 'removed') },
  ];
  const rows = groups.flatMap(({ heading, items }) =>
    items.map((requirement, index) => ({ requirement, heading: index === 0 ? heading : null })),
  );

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <FlatList
        style={styles.screen}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.page}
        data={rows}
        keyExtractor={(row) => row.requirement.id}
        renderItem={({ item: { requirement, heading }, index }) => (
          <View style={styles.row}>
            {heading ? (
              <View style={styles.heading}>
                <SectionTitle title={heading} />
              </View>
            ) : null}
            <MyRequirementCard requirement={requirement} all={list} isFirst={index === 0} />
          </View>
        )}
        ListHeaderComponent={
          <>
            <ScreenHeader
              leading="back"
              title={TITLE}
              subtitle={`${openCount(list)} of ${MAX_OPEN_REQUIREMENTS} open`}
              right={<HeaderButton icon="plus" label="Post another" onPress={post} />}
            />
            {mine.error ? (
              <View style={styles.edges}>
                <RefreshError
                  message={describeFailure(mine.error, 'Could not refresh.')}
                  onRetry={() => void mine.refetch()}
                />
              </View>
            ) : null}
          </>
        }
        refreshControl={refresh}
      />
      <StatusBarCover />
      <StickyAction>
        <Button label="Post another" onPress={post} />
      </StickyAction>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  edges: { paddingHorizontal: pageEdge },
  loading: { paddingHorizontal: pageEdge, paddingTop: 16 },
  row: { paddingHorizontal: pageEdge, paddingTop: 12 },
  heading: { marginTop: 8, marginBottom: 12 },
});
