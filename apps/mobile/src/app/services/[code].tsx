import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { BusinessPage } from '@/features/trades/BusinessPage';
import { NearYou } from '@/features/trades/NearYou';
import { TradeTiles } from '@/features/trades/TradeTiles';
import { FIRST_TRADES } from '@/features/trades/tradeLayout';
import { useProvider } from '@/features/trades/useProviders';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { ApiError } from '@/lib/api';
import { pageEdge } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/services'));

/** One business's own page, and what stands there while it loads, fails or is gone. */
export default function ServiceDetail() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { code } = useLocalSearchParams<{ code: string }>();
  const { data: provider, error, isPending, refetch } = useProvider(code ?? '');

  if (provider)
    return <BusinessPage key={provider.listingCode} provider={provider} onBack={goBack} />;

  const isGone = !error || (error instanceof ApiError && error.status === 404);
  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <Stack.Screen options={{ headerShown: false, title: 'Business' }} />
      <ScreenHeader isPinned leading="back" onLeading={goBack} title="Business" />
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
              icon="shop"
              title="This business is no longer listed"
              message="It may have closed or taken a break."
              isAlert
            >
              <Button
                label="Search businesses"
                onPress={() => router.dismissTo('/services/search')}
              />
            </HousePanel>
            <View style={styles.near}>
              <NearYou count={2} />
            </View>
            <View style={styles.trades}>
              <SectionTitle
                title="Find another by trade"
                action={{
                  onPress: () => router.push('/trades'),
                  accessibilityLabel: 'See all trades',
                }}
              />
              <TradeTiles
                trades={FIRST_TRADES}
                onOpen={(trade) => router.push({ pathname: '/trades/[trade]', params: { trade } })}
              />
            </View>
          </View>
        ) : (
          <LoadFailed
            error={error}
            title="Couldn’t load this business"
            onRetry={() => void refetch()}
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  state: { flexGrow: 1, paddingTop: 20 },
  // Not on `state`: `LoadFailed` keeps its own margins.
  sides: { paddingHorizontal: pageEdge },
  near: { marginTop: 20 },
  trades: { marginTop: 20, gap: 12 },
});
