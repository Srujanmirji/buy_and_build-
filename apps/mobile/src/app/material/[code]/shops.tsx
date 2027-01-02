import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialPhoto } from '@/features/catalogue/MaterialPhoto';
import { groupByProduct, type GroupedProduct } from '@/features/catalogue/grouping';
import { useProduct } from '@/features/catalogue/useCatalogue';
import { useLocation } from '@/features/location/locationStore';
import { PincodeBox } from '@/features/location/PincodeBox';
import { CompareShops } from '@/features/marketplace/CompareShops';
import { EnquireSheet } from '@/features/marketplace/EnquireSheet';
import { MAX_SELLERS } from '@/features/marketplace/enquiry';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { specWords } from '@/features/marketplace/productWords';
import { ProductGone } from '@/features/marketplace/ProductGone';
import { useEnquirySheet } from '@/features/marketplace/useEnquirySheet';
import { useProductSellers } from '@/features/marketplace/useMarketplace';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StickyAction } from '@/features/ui/StickyAction';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const PAGE_END = 24;
const PHOTO = 56;

/** One product at every shop near the buyer, side by side: price, stock, how soon, and asking one or all of them. */
export default function CompareShopsPage() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { data, error, isPending, refetch } = useProduct(code);
  const group = data ? groupByProduct(data)[0] : undefined;
  if (group) return <Compare group={group} />;
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic">
        {!isPending && !error ? (
          <ProductGone />
        ) : (
          <>
            <ScreenHeader leading="back" title="Compare shops" />
            {error ? (
              <LoadProblem
                error={error}
                title="Couldn’t load this product"
                onRetry={() => void refetch()}
              />
            ) : (
              <View style={styles.loading}>
                <LoadingSkeleton label="Loading shops" variant="row" count={3} />
              </View>
            )}
          </>
        )}
      </ScrollView>
    </>
  );
}

function Compare({ group: { product } }: { group: GroupedProduct }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const { pincode } = useLocation();
  const { state, sort, setSort, retry } = useProductSellers(product.skuCode, pincode, {
    unit: product.unit,
    gstRateBp: product.gstRateBp,
  });
  const enquiry = useEnquirySheet(`/material/${product.skuCode}/shops`);
  const cards = state.kind === 'ready' ? state.cards : [];
  const inStock = Math.min(MAX_SELLERS, cards.filter((shop) => shop.inStock).length);
  const { skuCode, name, unit, gstRateBp, category, imageUrl } = product;
  const enquire = (preselect?: string) =>
    enquiry.enquire({
      product: { skuCode, name, unit, gstRateBp, category, imageUrl },
      ...(preselect ? { preselect } : {}),
    });

  const content = () => {
    if (state.kind === 'no-pincode') {
      return (
        <View style={styles.block}>
          <PincodeBox
            title="Tell us where you are building"
            note="To see the shops near you and their prices."
          />
        </View>
      );
    }
    if (state.kind === 'loading') {
      return (
        <View style={styles.block}>
          <LoadingSkeleton label="Loading shops" variant="row" count={3} />
        </View>
      );
    }
    if (state.kind === 'error')
      return <LoadProblem error={state.error} title="Couldn’t load the shops" onRetry={retry} />;
    if (state.kind === 'none') {
      return (
        <ScreenState
          kind="empty"
          icon="shop"
          title="No shop has it yet"
          message={`Nobody who serves ${pincode ?? 'your pincode'} sells this yet.`}
          action={{ label: 'Ask our team', onPress: () => router.push(`/material/${skuCode}/ask`) }}
        />
      );
    }
    return (
      <CompareShops cards={cards} sort={sort} setSort={setSort} unit={unit} onEnquire={enquire} />
    );
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader
        leading="back"
        isPinned
        title="Compare shops"
        subtitle={
          cards.length > 0
            ? `${cards.length} ${cards.length === 1 ? 'shop' : 'shops'} near ${pincode}`
            : undefined
        }
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingLeft: pageEdge + insets.left,
          paddingRight: pageEdge + insets.right,
          paddingBottom: PAGE_END + (inStock > 1 ? 0 : bottomInset),
        }}
      >
        <OverlapCard>
          <View style={styles.product} accessible>
            <View style={styles.photo}>
              <MaterialPhoto category={category} imageUrl={imageUrl} height={PHOTO} iconSize={24} />
            </View>
            <View style={styles.words}>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>{name}</Text>
              {product.specification ? (
                <Text style={[textStyles.note, { color: c.muted }]}>
                  {specWords(product.specification)}
                </Text>
              ) : null}
            </View>
          </View>
        </OverlapCard>
        {content()}
      </ScrollView>
      {inStock > 1 ? (
        <StickyAction price="Want one price?" note="Ask the shops that have it">
          <Button label={`Ask ${inStock} shops`} onPress={() => enquire()} />
        </StickyAction>
      ) : null}
      <EnquireSheet {...enquiry.sheet} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loading: { padding: pageEdge },
  block: { marginTop: 12 },
  product: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: {
    width: PHOTO,
    height: PHOTO,
    overflow: 'hidden',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  words: { flex: 1, gap: 1 },
});
