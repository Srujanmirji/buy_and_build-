import { StyleSheet, Text, View } from 'react-native';
import { RefreshError } from '@/features/estate/RefreshError';
import { Button } from '@/features/ui/Button';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { useProviders } from './useProviders';

/** Under a list of businesses: a failed refresh, a failed page, and Show more. */
export function DirectoryFooter({
  list,
  onRetry,
}: {
  list: ReturnType<typeof useProviders>;
  onRetry: () => void;
}) {
  const c = useColors();
  const { data, error, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } =
    list;
  if (!data) return null;
  return (
    <View style={styles.footer}>
      {error && !isFetchNextPageError && data.items.length > 0 ? (
        <RefreshError message={error.message} onRetry={onRetry} />
      ) : null}
      {isFetchNextPageError ? (
        <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
          Could not load more. Try again.
        </Text>
      ) : null}
      {/* A button, not load-on-scroll: the count above says how many are left. */}
      {hasNextPage ? (
        <Button
          label="Show more"
          variant="secondary"
          isLoading={isFetchingNextPage}
          onPress={() => void fetchNextPage()}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: pageEdge, paddingTop: 16, gap: 16 },
});
