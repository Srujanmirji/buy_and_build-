import { useMemo, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrowseMaterials } from '@/features/catalogue/BrowseMaterials';
import { BuildingWith } from '@/features/catalogue/BuildingWith';
import { homeTiles } from '@/features/catalogue/categoryList';
import { CementTop } from '@/features/catalogue/CementTop';
import { groupByProduct, mergeOptions } from '@/features/catalogue/grouping';
import { HomeOrHand, HowItWorks } from '@/features/catalogue/HomeExtras';
import { MaterialsEmpty, MaterialsLoading, MaterialsProblem } from '@/features/catalogue/MaterialsStates';
import { leadCard } from '@/features/catalogue/shelfLayout';
import { useCategories, useShelf } from '@/features/catalogue/useCatalogue';
import { RefreshError } from '@/features/estate/RefreshError';
import { useLocation } from '@/features/location/locationStore';
import { EnquireSheet } from '@/features/marketplace/EnquireSheet';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { SellersNearYou } from '@/features/marketplace/SellersNearYou';
import { useEnquirySheet } from '@/features/marketplace/useEnquirySheet';
import { SectionHeader } from '@/features/navigation/SectionHeader';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, refreshColors } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const useCards = (rows: Parameters<typeof groupByProduct>[0] | undefined) =>
  useMemo(() => mergeOptions(groupByProduct(rows ?? [])), [rows]);

/**
 * The Materials home: cement prices first, then one material large and the other
 * categories, the shops nearby with more materials under them, and the way to the other sections.
 */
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
  const bottom = PAGE_END + tabSpace;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  const refresh = () => {
    void categories.refetch();
    void shelf.refetch();
    void cement.refetch();
  };

  const content = (): ReactNode => {
    if (isWaiting) return <MaterialsLoading />;
    if (problem) return <MaterialsProblem error={problem} onRetry={refresh} bottom={bottom} />;
    if (cards.length === 0) {
      return (
        <>
          <MaterialsEmpty />
          <View style={[styles.afterEmpty, sides]}>
            <HomeOrHand />
          </View>
        </>
      );
    }
    return (
      <>
        <CementTop cards={cementCards} pincode={pincode} />
        <View style={[styles.section, sides]}>
          {failed?.error ? <RefreshError message={failed.error.message} onRetry={refresh} /> : null}
          <BuildingWith
            lead={leadCard(cards)}
            categories={homeTiles(categories.data ?? [])}
            pincode={pincode}
            asksPincode={cementCards.length === 0}
            onEnquire={enquiry.enquire}
          />
        </View>
        {MATERIALS_ORDERING ? null : (
          <SellersNearYou pincode={pincode} onEnquire={enquiry.enquire}>
            <BrowseMaterials cards={cards} categories={categories.data ?? []} pincode={pincode} onEnquire={enquiry.enquire} />
          </SellersNearYou>
        )}
        <View style={[styles.section, sides]}>
          <HowItWorks />
        </View>
        <View style={[styles.section, sides]}>
          <HomeOrHand />
        </View>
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
        // A failed page keeps the room inside its amber, so the colour runs under the tab bar.
        contentContainerStyle={[styles.page, { paddingBottom: problem ? 0 : bottom }]}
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
        {content()}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="neutral" />
      <EnquireSheet {...enquiry.sheet} />
      <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  section: { marginTop: 36 },
  afterEmpty: { marginTop: 28 },
});
