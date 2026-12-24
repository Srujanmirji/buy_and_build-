import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BusinessPage } from '@/features/trades/BusinessPage';
import { ShopShut } from '@/features/trades/ShopShut';
import { useProvider } from '@/features/trades/useProviders';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ApiError } from '@/lib/api';
import { pageEdge, scale } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/services'));

/** One business's own page, and what stands there while it loads, fails or is gone. */
export default function ServiceDetail() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const insets = useSafeAreaInsets();
  const { code } = useLocalSearchParams<{ code: string }>();
  const { data: provider, error, isPending, refetch } = useProvider(code ?? '');

  if (provider)
    return <BusinessPage key={provider.listingCode} provider={provider} onBack={goBack} />;

  const isGone = !error || (error instanceof ApiError && error.status === 404);
  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ headerShown: false, title: 'Business' }} />
      <View
        style={[styles.back, { paddingTop: insets.top + 8, paddingLeft: pageEdge + insets.left }]}
      >
        <RoundIconButton icon="chevronLeft" label="Back" onPress={goBack} variant="onPage" />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.state, { paddingBottom: 24 + bottomInset }]}
      >
        {isPending ? (
          <View style={styles.sides}>
            <LoadingSkeleton label="Loading this business" variant="full" count={1} />
          </View>
        ) : isGone ? (
          <View style={styles.sides}>
            <HousePanel
              tone="services"
              title="This business is no longer listed"
              message="Search for another one by trade."
              art={
                <View style={styles.shop}>
                  <ShopShut />
                </View>
              }
              isAlert
            >
              <Button
                label="Search businesses"
                onPress={() => router.dismissTo('/services/search')}
              />
            </HousePanel>
          </View>
        ) : (
          <LoadFailed
            error={error}
            title="Couldn’t load this business"
            tone="services"
            onRetry={() => void refetch()}
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  back: { alignItems: 'flex-start' },
  state: { flexGrow: 1, paddingTop: 20 },
  // Not on `state`: `LoadFailed` keeps its own margins.
  sides: { paddingHorizontal: pageEdge },
  shop: { alignSelf: 'stretch', paddingTop: 68 * scale },
});
