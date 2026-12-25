import { Stack, router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RefreshError } from '@/features/estate/RefreshError';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { BusinessCard } from '@/features/trades/BusinessCard';
import { useMyProviders } from '@/features/trades/useProviders';
import { Button } from '@/features/ui/Button';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** How far the first card reaches up over the header. */
const LIFT = 172;

const listOne = () => router.push('/sell/service');

/** The businesses this account has listed, and what can be done with each. */
export default function YourBusiness() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const { user, uncheckedReason } = useSession();
  const { data, error, refetch, isRefetching } = useMyProviders(user?.id ?? null);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const hasOne = data !== undefined && data.length > 0;

  const content = () => {
    if (uncheckedReason !== null) return <SessionUnchecked />;
    if (!data) {
      return error ? (
        <LoadFailed
          error={error}
          title="Couldn’t load your business"
          tone="services"
          onRetry={() => void refetch()}
        />
      ) : (
        <View style={[styles.loading, sides]}>
          <LoadingSkeleton label="Loading your business" variant="row" />
        </View>
      );
    }
    if (data.length === 0) {
      return (
        <ScreenState
          kind="empty"
          tone="services"
          title="You have not listed a business"
          message="List it, and people looking for your kind of work can find you."
          action={{ label: 'List your business', onPress: listOne }}
        />
      );
    }
    return (
      <View style={[styles.cards, sides]}>
        {data.map((business, index) => (
          <BusinessCard key={business.listingCode} business={business} isFirst={index === 0} />
        ))}
        {error ? <RefreshError message={error.message} onRetry={() => void refetch()} /> : null}
        <Button label="List your business" icon="plus" onPress={listOne} />
        <Text style={[textStyles.note, { color: c.muted }]}>
          Being listed is not being verified. A verified badge is something our team adds after
          checking.
        </Text>
      </View>
    );
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Your business' }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
          />
        }
      >
        <ScreenHeader
          leading="back"
          onLeading={() => (router.canGoBack() ? router.back() : router.replace('/sell'))}
          title="Your business"
          tone="services"
          overlap={hasOne ? LIFT - 6 : 0}
        />
        <View style={hasOne && { marginTop: -LIFT }}>{content()}</View>
      </ScrollView>
      <StatusBarCover tone="services" />
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  loading: { paddingTop: 24 },
  cards: { gap: 14 },
});
