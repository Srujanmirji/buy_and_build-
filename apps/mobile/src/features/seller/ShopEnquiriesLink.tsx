import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { LinkRows } from '@/features/estate/SellParts';
import { pageEdge } from '@/lib/theme';
import { useHasShop } from './useSeller';

/** The Sell tab's way to the enquiries buyers sent, shown only to an account that has a shop. */
export function ShopEnquiriesLink({ userId }: { userId: string | null }) {
  if (!useHasShop(userId)) return null;
  return (
    <View style={styles.row}>
      <LinkRows
        rows={[
          {
            title: 'Enquiries to your shop',
            value: 'See all',
            onPress: () => router.push('/sell/enquiries'),
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: pageEdge, paddingTop: 24 },
});
