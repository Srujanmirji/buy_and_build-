import { Stack, router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { NoteCard } from '@/features/account/NoteCard';
import { useCart } from '@/features/cart/cartStore';
import { IconRow } from '@/features/catalogue/IconRow';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge } from '@/lib/theme';

/** Orders, signed out: what signing in shows, and the button that does it. It asks the server for nothing. */
export function OrdersGuest() {
  const tabSpace = useTabBarSpace();
  const { count } = useCart();
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Orders', headerShown: false }} />
      <ScreenHeader isPinned title="Orders" />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
      >
        <ScreenState
          kind="empty"
          icon="lock"
          title="Sign in to see your orders"
          message="Use the mobile number you ordered with. We send a code, no password needed."
          action={{ label: 'Sign in', onPress: () => router.push('/auth?next=%2Forders') }}
        />
        <View style={styles.page}>
          <SectionTitle title="Once you are in" />
          <OverlapCard>
            <IconRow icon="lorry" title="Follow your order" detail="From the shop to your site" />
            <IconRow icon="receipt" title="Find every bill" detail="With GST" isRuled />
          </OverlapCard>
          {count > 0 ? (
            <NoteCard
              icon="check"
              tone="good"
              title="Your basket is safe"
              message={`${count === 1 ? '1 item stays' : `${count} items stay`} in it when you sign in.`}
            />
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingHorizontal: pageEdge, gap: 12 },
});
