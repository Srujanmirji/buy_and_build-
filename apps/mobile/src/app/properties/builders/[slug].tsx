import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { BuilderDetail } from '@/features/projects/BuilderDetail';
import { useBuilder } from '@/features/projects/useBuilders';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { ApiError } from '@/lib/api';
import { pageEdge } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const PAGE_END = 24;

/** One builder's page, or why there is none: still loading, not listed, or not reached. */
export default function BuilderPage() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const builder = useBuilder(slug ?? '');
  const isNotFound = builder.error instanceof ApiError && builder.error.status === 404;

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      {/* The photo runs under the status bar, and every state draws its own Back. */}
      <Stack.Screen options={{ headerShown: false, title: 'Builder' }} />
      {builder.data && !isNotFound ? (
        <BuilderDetail key={builder.data.builder.slug} {...builder.data} />
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.state, { paddingBottom: PAGE_END + bottomInset }]}
        >
          <ScreenHeader leading="back" />
          {builder.isPending ? (
            <View style={styles.loading}>
              <LoadingSkeleton label="Loading the builder" variant="full" count={2} />
            </View>
          ) : isNotFound ? (
            <ScreenState
              kind="empty"
              icon="building"
              title="This builder is not listed"
              message={builder.error?.message ?? ''}
              action={{
                label: 'See all builders',
                onPress: () => router.dismissTo('/builders', { withAnchor: true }),
              }}
            />
          ) : builder.error ? (
            <LoadFailed
              error={builder.error}
              title="Couldn’t load this builder"
              tone="properties"
              onRetry={() => void builder.refetch()}
            />
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  state: { flexGrow: 1 },
  loading: { paddingHorizontal: pageEdge },
});
