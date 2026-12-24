import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import type { Sku } from '@buybuild/contracts/types';
import { formatINRRange } from '@buybuild/utils/formatters';
import { aboutTitle } from '@/features/catalogue/categoryList';
import { groupByProduct, type GroupedProduct } from '@/features/catalogue/grouping';
import { useProduct } from '@/features/catalogue/useCatalogue';
import { useLocation } from '@/features/location/locationStore';
import { CartOffers } from '@/features/marketplace/CartOffers';
import { CompareSellers } from '@/features/marketplace/CompareSellers';
import { EnquireSheet } from '@/features/marketplace/EnquireSheet';
import { HeroLoading } from '@/features/marketplace/HeroLoading';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { OptionPicker } from '@/features/marketplace/OptionPicker';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { ProductDetails } from '@/features/marketplace/ProductDetails';
import { ProductFacts } from '@/features/marketplace/ProductFacts';
import { ProductSellers } from '@/features/marketplace/ProductSellers';
import { canEnquire } from '@/features/marketplace/enquiry';
import { useEnquirySheet } from '@/features/marketplace/useEnquirySheet';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { oneOf, packOf } from '@/features/marketplace/productWords';
import { Button } from '@/features/ui/Button';
import { PhotoHero } from '@/features/ui/PhotoHero';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { pageEdge, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const PAGE_END = 48;
/** The design's photo: 700 high on a 412 wide phone. */
const PHOTO_RATIO = 700 / 412;

/**
 * One material's own page, and every seller who can deliver it here.
 *
 * It asks for this product alone, by its SKU code, from the endpoint the shelf
 * reads, so there is no second copy of a price and no catalogue to download.
 * The price on the photo is the range across sellers; each seller's own is in
 * the list under it, cheapest first.
 *
 * No star rating: nothing in the API can write one, so every rating in the
 * catalogue today is seed data.
 */
export default function MaterialDetail() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { data, error, isPending, refetch } = useProduct(code);
  const group = data ? groupByProduct(data)[0] : undefined;

  if (isPending) {
    return (
      <Page>
        <HeroLoading label="Loading product" ratio={PHOTO_RATIO} top={<Back />} />
      </Page>
    );
  }

  // A missing product and an unreachable server are different answers, and
  // "not found" is a lie when nobody managed to look.
  if (!group) {
    return (
      <Page>
        <ScreenHeader leading="back" />
        {error ? (
          <LoadProblem error={error} title="Couldn’t load this product" onRetry={() => void refetch()} />
        ) : (
          <ScreenState
            kind="empty"
            title="Not in the catalogue"
            message="This product is no longer in the catalogue."
            action={{ label: 'See all materials', onPress: () => router.dismissTo('/materials') }}
          />
        )}
      </Page>
    );
  }

  return <Product group={group} />;
}

function Product({ group }: { group: GroupedProduct }) {
  const c = useColors();
  const { pincode } = useLocation();
  const enquiry = useEnquirySheet(`/material/${group.product.skuCode}`);
  const [isPickingPincode, setPickingPincode] = useState(false);

  const { product, offers, offerCount, sellerCount } = group;
  const range = product.priceRange ?? null;
  const pack = packOf(product.unit, product.specification);
  const enquire = (preselect?: string) =>
    enquiry.enquire({
      product: { skuCode: product.skuCode, name: product.name, unit: product.unit },
      ...(preselect ? { preselect } : {}),
    });

  return (
    <Page>
      <PhotoHero
        photo={imageUri(product.imageUrl, ASSET_BASE_URL)}
        isOnPlate
        ratio={PHOTO_RATIO}
        top={<Back />}
        title={range ? formatINRRange(range) : 'Price on request'}
        titleUnit={range ? oneOf(product.unit) : undefined}
        line={product.name}
        detail={[pack, range ? 'Prices incl. GST' : null].filter(Boolean).join(' · ') || undefined}
        noPhotoLabel="No photo"
        fallbackIcon="box"
        actionsGap={24}
      >
        {/* Not offered where no seller has it: there is nobody to ask. */}
        {!MATERIALS_ORDERING && canEnquire(pincode, sellerCount) ? (
          <>
            <Button label="Enquire now" onPress={() => enquire()} />
            <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>
              Sellers get your name and number and call you back
            </Text>
          </>
        ) : null}
      </PhotoHero>

      <View style={styles.body}>
        {/* Its sizes or grades, each its own page. */}
        <OptionPicker skuCode={product.skuCode} />
        {MATERIALS_ORDERING ? null : (
          <ProductSellers
            skuCode={product.skuCode}
            unit={product.unit}
            gstRateBp={product.gstRateBp}
            onSetPincode={() => setPickingPincode(true)}
          />
        )}
        <ProductFacts product={product} title={aboutTitle(product.category)} />

        {/* From here down nothing is in the design: working features it leaves out. */}
        {MATERIALS_ORDERING ? (
          <CartOffers offers={offers.filter(isBuyable)} sellerCount={offerCount} />
        ) : (
          <CompareSellers
            skuCode={product.skuCode}
            unit={product.unit}
            gstRateBp={product.gstRateBp}
            onEnquire={enquire}
          />
        )}
        <ProductDetails product={product} hasSpecification={pack === null} />
      </View>

      <EnquireSheet {...enquiry.sheet} />
      <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />
    </Page>
  );
}

const isBuyable = (offer: Sku) => offer.offerId !== null && offer.pricePaise !== null;

function Page({ children }: { children: ReactNode }) {
  const bottomInset = useBottomInset();
  const { isScrolled, scrolling } = useScrolled();
  return (
    <>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + bottomInset }]}
      >
        <Stack.Screen options={{ headerShown: false }} />
        {children}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
    </>
  );
}

function Back() {
  return (
    <RoundIconButton
      icon="chevronLeft"
      label="Back"
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/materials'))}
    />
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  note: { textAlign: 'center' },
  body: { paddingHorizontal: pageEdge },
});
