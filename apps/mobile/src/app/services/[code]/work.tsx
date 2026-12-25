import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PastWorkPage } from '@/features/trades/PastWorkPage';
import { usePastWork, useProvider } from '@/features/trades/useProviders';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenState } from '@/features/ui/ScreenState';
import { ApiError } from '@/lib/api';
import { pageEdge } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

/** Photos of one business's past work, and what stands there while it loads, fails or is empty. */
export default function PastWork() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  const provider = useProvider(code);
  const work = usePastWork(code);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(`/services/${code}`));

  if (provider.data && work.data && work.data.length > 0) {
    return <PastWorkPage provider={provider.data} work={work.data} onBack={goBack} />;
  }

  const error = provider.error ?? work.error;
  // Gone or paused: the business's own page says so; "Try again" never would.
  if (error instanceof ApiError && error.status === 404) {
    return <Redirect href={`/services/${code}`} />;
  }
  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false, title: 'Past work' }} />
      <View
        style={[styles.back, { paddingTop: insets.top + 8, paddingLeft: pageEdge + insets.left }]}
      >
        <RoundIconButton icon="chevronLeft" label="Back" onPress={goBack} variant="onPage" />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.state, { paddingBottom: 24 + bottomInset }]}
      >
        {error ? (
          <LoadFailed
            error={error}
            title="Couldn’t load their work"
            tone="services"
            onRetry={() => void Promise.all([provider.refetch(), work.refetch()])}
          />
        ) : work.data?.length === 0 ? (
          <ScreenState
            kind="empty"
            tone="services"
            title="No past work yet"
            message="This business has not added any photos of its work."
          />
        ) : (
          <View style={styles.sides}>
            <LoadingSkeleton label="Loading their work" variant="full" count={1} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  back: { alignItems: 'flex-start' },
  state: { flexGrow: 1, paddingTop: 20 },
  sides: { paddingHorizontal: pageEdge },
});
