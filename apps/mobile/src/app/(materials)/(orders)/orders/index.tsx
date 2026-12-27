import { useMemo, useState } from 'react';
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { OrderCard } from '@/features/orders/OrderCard';
import {
  ORDER_FILTERS,
  asOrderFilter,
  matchingOrders,
  orderSections,
} from '@/features/orders/orderDisplay';
import { OrdersGuest } from '@/features/orders/OrdersGuest';
import { useMyOrders } from '@/features/orders/useMyOrders';
import { Chip } from '@/features/ui/Chip';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SearchPill } from '@/features/ui/SearchPill';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { isOffline } from '@/lib/network';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, refreshColors } from '@/lib/theme';

/**
 * Every order this account has placed: the ones still coming, then earlier ones.
 *
 * Before this, an order existed in the app for exactly as long as its
 * confirmation screen stayed open. Leave it, and the only way back was to
 * remember the order code.
 *
 * Signed out shows `OrdersGuest` instead, so nothing here asks for orders without an account.
 */
function Orders({ userId }: { userId: string }) {
  const tabSpace = useTabBarSpace();
  const { data, error, isPending, refetch, isRefetching } = useMyOrders(userId);
  const params = useLocalSearchParams<{ show?: string }>();
  const filter = asOrderFilter(params.show);
  const [words, setWords] = useState('');
  const setFilter = (id: string) => router.setParams({ show: id === 'all' ? '' : id });
  const sections = useMemo(
    () => orderSections(matchingOrders(data ?? [], words), filter),
    [data, filter, words],
  );
  const hasOrders = (data ?? []).length > 0;

  const empty = () => {
    if (isPending) {
      return (
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading your orders" variant="row" count={3} />
        </View>
      );
    }
    if (hasOrders) {
      return (
        <ScreenState
          kind="empty"
          icon="receipt"
          title="No orders here"
          message="None of your orders match this."
          action={{
            label: 'Show all',
            onPress: () => {
              setWords('');
              setFilter('all');
            },
          }}
        />
      );
    }
    if (error) {
      const isUnsent = isOffline(error);
      return (
        <ScreenState
          kind={isUnsent ? 'offline' : 'error'}
          title={isUnsent ? 'You seem to be offline' : 'Couldn’t load your orders'}
          message={isUnsent ? 'Check your connection and try again.' : error.message}
          action={{ label: 'Try again', onPress: () => void refetch() }}
        />
      );
    }
    return (
      <ScreenState
        kind="empty"
        icon="receipt"
        title="No orders yet"
        message="When you buy materials, you can follow the order and see its bill here."
        action={{ label: 'Shop materials', onPress: () => router.push('/materials') }}
      />
    );
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Orders', headerShown: false }} />
      <ScreenHeader isPinned title="Orders">
        {hasOrders ? (
          <>
            <SearchPill
              value={words}
              onChangeText={setWords}
              placeholder="Order number or material"
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -pageEdge }}
              contentContainerStyle={styles.line}
              accessibilityLabel="Which orders"
            >
              {ORDER_FILTERS.map(({ id, label }) => (
                <Chip
                  key={id}
                  isOnHeader
                  label={label}
                  isSelected={id === filter}
                  onPress={() => setFilter(id)}
                />
              ))}
            </ScrollView>
          </>
        ) : null}
      </ScreenHeader>
      <SectionList
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        sections={sections}
        keyExtractor={(order) => order.orderCode}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
          />
        }
        ListEmptyComponent={empty}
        renderSectionHeader={({ section }) => (
          <View style={styles.heading}>
            <SectionTitle title={section.title} />
          </View>
        )}
        renderItem={({ item }) => (
          <View style={styles.inset}>
            <OrderCard order={item} />
          </View>
        )}
      />
    </View>
  );
}

/**
 * While materials take enquiries instead of orders (MATERIALS_ORDERING), a
 * link to this screen goes to Materials, as the cart and checkout do.
 */
export default function OrdersScreen() {
  const { user } = useSession();
  if (!MATERIALS_ORDERING) return <Redirect href="/materials" />;
  return user ? <Orders userId={user.id} /> : <OrdersGuest />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  line: { gap: 8, paddingHorizontal: pageEdge },
  loading: { padding: pageEdge },
  inset: { paddingHorizontal: pageEdge },
  heading: { paddingHorizontal: pageEdge, marginTop: 20 },
});
