import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Sku } from '@buybuild/contracts/types';
import { aboutTitle } from '@/features/catalogue/categoryList';
import { AlsoNeed } from '@/features/catalogue/AlsoNeed';
import { groupByProduct, type GroupedProduct } from '@/features/catalogue/grouping';
import { TintCard } from '@/features/catalogue/TintCard';
import { useProduct } from '@/features/catalogue/useCatalogue';
import { useLocation } from '@/features/location/locationStore';
import { PincodeBox } from '@/features/location/PincodeBox';
import { AddBar, CartOffers } from '@/features/marketplace/CartOffers';
import { EnquireSheet } from '@/features/marketplace/EnquireSheet';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { OptionPicker } from '@/features/marketplace/OptionPicker';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { ProductFacts } from '@/features/marketplace/ProductFacts';
import { ProductGone } from '@/features/marketplace/ProductGone';
import { ProductHeader, ProductLoading, ProductPanel } from '@/features/marketplace/ProductHero';
import { ProductPhotoRow } from '@/features/marketplace/ProductPhotoRow';
import { ProductSellers } from '@/features/marketplace/ProductSellers';
import { canEnquire } from '@/features/marketplace/enquiry';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { enquireLabel, packOf, priceWords, specWords } from '@/features/marketplace/productWords';
import { useEnquirySheet } from '@/features/marketplace/useEnquirySheet';
import { useListButton } from '@/features/marketplace/useMaterialList';
import { useProductOptions, useProductSellers } from '@/features/marketplace/useMarketplace';
import { ReportProduct } from '@/features/reveals/ReportProduct';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StickyAction } from '@/features/ui/StickyAction';
import { displayMaxScale, pageEdge, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const PAGE_END = 24;

/**
 * One material's own page, and every seller who can deliver it here.
 *
 * It asks for this product alone, by its SKU code, from the endpoint the shelf
 * reads, so there is no second copy of a price and no catalogue to download.
 * The price at the top is the range across sellers; each seller's own is in
 * the list under it, cheapest first.
 *
 * No star rating: nothing in the API can write one, so every rating in the
 * catalogue today is seed data.
 */
export default function MaterialDetail() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { data, error, isPending, refetch } = useProduct(code);
  const group = data ? groupByProduct(data)[0] : undefined;
  // Sizes and grades sit above the sellers, so a page that has them waits for them: what is under them must not jump.
  const hasOptions = (group?.product.group?.optionCount ?? 0) > 1;
  const options = useProductOptions(group && hasOptions ? group.product.skuCode : null);

  if (isPending || options.isLoading) {
    return (
      <Page header={<ScreenHeader leading="back" isPinned title="Product" />}>
        <ProductLoading />
      </Page>
    );
  }

  // A missing product and an unreachable server are different answers, and
  // "not found" is a lie when nobody managed to look.
  if (!group) {
    return error ? (
      <Page header={<ScreenHeader leading="back" isPinned title="Product" />}>
        <LoadProblem error={error} title="Couldn’t load this product" onRetry={() => void refetch()} />
      </Page>
    ) : (
      <Page>
        <ProductGone />
      </Page>
    );
  }

  return <Product group={group} />;
}

function Product({ group }: { group: GroupedProduct }) {
  const c = useColors();
  const { pincode } = useLocation();
  const [isPickingPincode, setPickingPincode] = useState(false);
  const { product, offers, offerCount, sellerCount } = group;
  const enquiry = useEnquirySheet(`/material/${product.skuCode}`);
  const sellers = useProductSellers(product.skuCode, pincode, { unit: product.unit, gstRateBp: product.gstRateBp });
  const { kind } = sellers.state;
  const listButton = useListButton();
  // The product's own count already says nobody has it, so the page does not change shape once the sellers answer.
  const isNobody = kind === 'none' || (kind === 'loading' && sellerCount === 0);
  const shops = sellers.state.kind === 'ready' ? sellers.state.cards : null;
  const enquire = () =>
    enquiry.enquire({
      product: { skuCode: product.skuCode, name: product.name, unit: product.unit, gstRateBp: product.gstRateBp, category: product.category, imageUrl: product.imageUrl },
    });
  // Not offered where no seller has it: there is nobody to ask.
  const canList = !MATERIALS_ORDERING && !isNobody && canEnquire(pincode, sellerCount);
  const pack = packOf(product.unit, product.specification);
  const { price, caption } = priceWords(product.priceRange, product.unit, pack);
  const buyable = offers.filter(isBuyable);
  const [cheapest] = buyable;

  const footer = () => {
    if (canList) {
      // No price here, which the first card has: three things do not fit on a small phone.
      const ask =
        pincode === null ? undefined : (
          <Button label="Enquire" variant="secondary" accessibilityLabel={enquireLabel(shops?.length ?? sellerCount, shops?.[0]?.name)} onPress={() => enquire()} />
        );
      return (
        <StickyAction secondary={ask}>
          <Button {...listButton(product.skuCode, product.name)} />
        </StickyAction>
      );
    }
    return MATERIALS_ORDERING && cheapest ? <AddBar offer={cheapest} /> : null;
  };

  return (
    <Page header={<ProductHeader product={product} />} footer={footer()}>
      <ProductPanel product={product} />
      <Sides>
        <OverlapCard>
          {/* An unknown price is not called "on request" where nobody has looked, or nobody has it. */}
          {product.priceRange || (pincode !== null && !isNobody) ? (
            <>
              <Text style={[textStyles.display, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>
                {price}
              </Text>
              {caption ? <Text style={[textStyles.note, { color: c.muted }]}>{caption}</Text> : null}
            </>
          ) : (
            <Text style={[textStyles.heading, { color: c.ink }]}>{product.name}</Text>
          )}
          {pack === null && product.specification ? (
            <Text style={[textStyles.body, styles.specification, { color: c.ink }]}>{specWords(product.specification)}</Text>
          ) : null}
          <ProductPhotoRow product={product} />
        </OverlapCard>
        {MATERIALS_ORDERING ? null : (
          <Missing product={product} pincode={pincode} isNobody={isNobody} onChangePincode={() => setPickingPincode(true)} />
        )}
        {/* Its sizes or grades, each its own page. */}
        <OptionPicker skuCode={product.skuCode} />
        {MATERIALS_ORDERING ? (
          <CartOffers offers={buyable} sellerCount={offerCount} />
        ) : (
          <ProductSellers state={sellers.state} retry={sellers.retry} onCompare={() => router.push(`/material/${product.skuCode}/shops`)} />
        )}
        {/* The steel page is drawn with "Specification". */}
        <ProductFacts product={product} title={product.category === 'steel' ? 'Specification' : aboutTitle(product.category)} />
        <ReportProduct code={product.skuCode} />
        {/* Last, so nothing jumps when it loads. */}
        <AlsoNeed product={product} />
      </Sides>

      <EnquireSheet {...enquiry.sheet} />
      <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />
    </Page>
  );
}

interface MissingProps {
  product: Sku;
  pincode: string | null;
  isNobody: boolean;
  onChangePincode: () => void;
}

/** No pincode asks for one; a pincode nobody serves says so and offers another pincode, or our team. */
function Missing({ product, pincode, isNobody, onChangePincode }: MissingProps) {
  if (pincode === null) {
    return (
      <View style={styles.missing}>
        <PincodeBox title="Tell us where you are building" note="To see the shops near you and their prices." />
      </View>
    );
  }
  if (!isNobody) return null;
  return (
    <View style={styles.missing}>
      <TintCard icon="shop" title={`No shop near ${pincode} has it yet`} detail="Nobody who serves your pincode sells this yet.">
        <Button label="Change pincode" onPress={onChangePincode} />
        <Button label="Ask our team" variant="secondary" onPress={() => router.push(`/material/${product.skuCode}/ask`)} />
      </TintCard>
    </View>
  );
}

const isBuyable = (offer: Sku) => offer.offerId !== null && offer.pricePaise !== null;

function Sides({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>{children}</View>;
}

/** A `header` stays put over the page, and the footer under it. Without one the page's own header scrolls with it. */
function Page({ children, header, footer }: { children: ReactNode; header?: ReactNode; footer?: ReactNode }) {
  const bottomInset = useBottomInset();
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      {header}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior={header ? 'never' : 'automatic'}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + (footer ? 0 : bottomInset) }]}
      >
        {children}
      </ScrollView>
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  missing: { marginTop: 12 },
  specification: { marginTop: 6 },
});
