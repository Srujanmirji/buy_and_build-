import { useMemo, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrowseMaterials } from '@/features/catalogue/BrowseMaterials';
import { homeTiles } from '@/features/catalogue/categoryList';
import { groupByProduct, mergeOptions } from '@/features/catalogue/grouping';
import { CementPrices, HomeGroups, HomeOrHand, HowItWorks, WhyPincode } from '@/features/catalogue/HomeExtras';
import { MaterialsEmpty, MaterialsLoading, MaterialsProblem } from '@/features/catalogue/MaterialsStates';
import { openMaterialSearch } from '@/features/catalogue/openMaterialSearch';
import { pricedFirst, yardCards } from '@/features/catalogue/shelfLayout';
import { useCategories, useShelf } from '@/features/catalogue/useCatalogue';
import { YardCard } from '@/features/catalogue/YardCard';
import { RefreshError } from '@/features/estate/RefreshError';
import { useLocation } from '@/features/location/locationStore';
import { PincodeBox } from '@/features/location/PincodeBox';
import { EnquireSheet } from '@/features/marketplace/EnquireSheet';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { SellersNearYou } from '@/features/marketplace/SellersNearYou';
import { useEnquirySheet } from '@/features/marketplace/useEnquirySheet';
import { SectionHeader } from '@/features/navigation/SectionHeader';
import { SectionStrip } from '@/features/navigation/SectionStrip';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { SearchPill } from '@/features/ui/SearchPill';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, refreshColors } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const useCards = (rows: Parameters<typeof groupByProduct>[0] | undefined) =>
  useMemo(() => mergeOptions(groupByProduct(rows ?? [])), [rows]);

/** The Materials home: a few prices or the pincode, the groups, the shops nearby, more materials and the way to the other sections. */
export default function Materials() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { pincode } = useLocation();
  const tabSpace = useTabBarSpace();
  const { isScrolled, scrolling } = useScrolled();
  const shelf = useShelf({ q: '', category: null });
  const cement = useShelf({ q: '', category: 'cement' });
  const categories = useCategories();
  const cards = useCards(shelf.data);
  const cementCards = useCards(cement.data);
  // All three draw this page, so it waits for all three to answer or fail. `isFetched`, unlike
  // `isPending`, stays true while Try again runs, so the page is not swapped for the skeleton.
  const isWaiting = shelf.isPending || !cement.isFetched || !categories.isFetched;
  // Material search shares the shelf; a next page that failed there is not this page's problem.
  const failed = [shelf, cement, categories].find((each) => each.isLoadingError || each.isRefetchError);
  const enquiry = useEnquirySheet('/materials');
  const [isPickingPincode, setPickingPincode] = useState(false);
  const problem = !isWaiting && cards.length === 0 ? shelf.error : null;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  const refresh = () => {
    void categories.refetch();
    void shelf.refetch();
    void cement.refetch();
  };

  const content = (): ReactNode => {
    if (isWaiting) return <MaterialsLoading />;
    if (problem) return <MaterialsProblem error={problem} onRetry={refresh} />;
    if (cards.length === 0) return <MaterialsEmpty onRetry={refresh} />;
    const featured = pricedFirst(cementCards, 1)[0];
    return (
      <>
        {failed?.error ? <RefreshError message={failed.error.message} onRetry={refresh} /> : null}
        {pincode ? (
          <YardCard cards={yardCards(cementCards, cards)} pincode={pincode} onEnquire={enquiry.enquire} />
        ) : (
          <PincodeBox title="Tell us where you are building" note="Shops and prices change by pincode." action="Show prices" />
        )}
        <HomeGroups groups={homeTiles(categories.data ?? [])} />
        {pincode && featured ? <CementPrices card={featured} pincode={pincode} onEnquire={enquiry.enquire} /> : null}
        {MATERIALS_ORDERING ? null : <SellersNearYou pincode={pincode} onEnquire={enquiry.enquire} />}
        {/* Its chips run to the edges of the screen. */}
        <View style={styles.wide}>
          <BrowseMaterials cards={cards} categories={categories.data ?? []} pincode={pincode} onEnquire={enquiry.enquire} />
        </View>
        {pincode ? <HowItWorks /> : <WhyPincode />}
        <HomeOrHand />
      </>
    );
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        style={{ backgroundColor: c.surface }}
        keyboardShouldPersistTaps="handled"
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={shelf.isRefetching}
            onRefresh={refresh}
            // Android draws the page under the status bar, so the spinner starts below it.
            progressViewOffset={process.env.EXPO_OS === 'android' ? insets.top : 0}
          />
        }
      >
        <SectionHeader
          section="materials"
          place={pincode ? `Near ${pincode}` : 'Set your pincode'}
          placeHint="Change your pincode"
          onPickPlace={() => setPickingPincode(true)}
        />
        <View style={[styles.search, sides]}>
          <SearchPill placeholder="Cement, steel, tiles" onPress={() => openMaterialSearch('shop', { isTyping: true })} />
        </View>
        <SectionStrip section="materials" />
        <View style={[styles.content, sides]}>{content()}</View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      <EnquireSheet {...enquiry.sheet} />
      <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  search: { paddingTop: 14, paddingBottom: 10 },
  content: { flexGrow: 1, paddingTop: 14, gap: 20 },
  wide: { marginHorizontal: -pageEdge },
});
