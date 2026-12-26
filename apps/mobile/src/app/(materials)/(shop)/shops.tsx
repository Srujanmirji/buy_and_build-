import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { openMaterialSearch } from '@/features/catalogue/openMaterialSearch';
import { TintCard } from '@/features/catalogue/TintCard';
import { useLocation } from '@/features/location/locationStore';
import { PincodeBox } from '@/features/location/PincodeBox';
import { PincodeCard } from '@/features/location/PincodeCard';
import { EnquireSheet } from '@/features/marketplace/EnquireSheet';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { ShopCard } from '@/features/marketplace/ShopCard';
import { useEnquirySheet } from '@/features/marketplace/useEnquirySheet';
import { useNearbySellers } from '@/features/marketplace/useMarketplace';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { pageEdge } from '@/lib/theme';

/** Every shop that serves the buyer's pincode. */
export default function Shops() {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const { pincode } = useLocation();
  const { state, retry } = useNearbySellers(pincode);
  const enquiry = useEnquirySheet('/shops');
  const [isPickingPincode, setPickingPincode] = useState(false);
  const cards = state.kind === 'ready' ? state.cards : [];

  const instead = () => {
    if (state.kind === 'loading') return <LoadingSkeleton label="Loading shops" variant="row" count={3} />;
    if (state.kind === 'error') return <LoadProblem error={state.error} title="Couldn’t load the shops" onRetry={retry} />;
    if (state.kind === 'empty') {
      return (
        <ScreenState
          kind="empty"
          icon="shop"
          title="No shops here yet"
          message={`No shop delivers to ${pincode} yet. Try another pincode, or look through the materials.`}
          action={{ label: 'Change pincode', onPress: () => setPickingPincode(true) }}
          secondaryAction={{ label: 'See all materials', onPress: () => openMaterialSearch('shop') }}
        />
      );
    }
    return null;
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader
        leading="back"
        isPinned
        title="Shops near you"
        subtitle={pincode ? `They deliver to ${pincode}` : undefined}
        right={<HeaderButton icon="search" label="Search materials" onPress={() => openMaterialSearch('shop', { isTyping: true })} />}
      />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        data={cards}
        keyExtractor={(seller) => seller.id}
        renderItem={({ item }) => <ShopCard seller={item} onEnquire={enquiry.enquire} />}
        contentContainerStyle={[
          styles.page,
          { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right, paddingBottom: PAGE_END + tabSpace },
        ]}
        ListHeaderComponent={
          pincode ? (
            <PincodeCard pincode={pincode} note="Prices and shops are for this pincode" onChange={() => setPickingPincode(true)} />
          ) : (
            <PincodeBox title="Tell us where you are building" note="Each shop picks the areas it serves." action="Show shops" />
          )
        }
        ListEmptyComponent={<View>{instead()}</View>}
        ListFooterComponent={
          cards.length > 0 ? (
            <TintCard icon="info" title="How it works" detail="Ask a shop and they call you with a price. You pay nothing to ask." />
          ) : null
        }
      />
      <EnquireSheet {...enquiry.sheet} />
      <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1, paddingTop: 12, gap: 12 },
});
