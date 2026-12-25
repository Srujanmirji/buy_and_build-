import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Sku } from '@buybuild/contracts/types';
import { aboutTitle } from '@/features/catalogue/categoryList';
import { groupByProduct, type GroupedProduct } from '@/features/catalogue/grouping';
import { useProduct } from '@/features/catalogue/useCatalogue';
import { useLocation } from '@/features/location/locationStore';
import { NoPincodePanel } from '@/features/location/NoPincodePanel';
import { CartOffers } from '@/features/marketplace/CartOffers';
import { EnquireSheet } from '@/features/marketplace/EnquireSheet';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { OptionPicker } from '@/features/marketplace/OptionPicker';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { ProductCard, ProductPrice } from '@/features/marketplace/ProductCard';
import { ProductDetails } from '@/features/marketplace/ProductDetails';
import { ProductFacts } from '@/features/marketplace/ProductFacts';
import { ProductGone } from '@/features/marketplace/ProductGone';
import { ProductGround, ProductLead, ProductLoading } from '@/features/marketplace/ProductHero';
import { ProductPhotoRow } from '@/features/marketplace/ProductPhotoRow';
import { ProductSellers } from '@/features/marketplace/ProductSellers';
import { canEnquire } from '@/features/marketplace/enquiry';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { packOf } from '@/features/marketplace/productWords';
import { useEnquirySheet } from '@/features/marketplace/useEnquirySheet';
import { useProductOptions, useProductSellers } from '@/features/marketplace/useMarketplace';
import { ReportProduct } from '@/features/reveals/ReportProduct';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import type { SectionTone } from '@/features/ui/tone';
import { pageEdge, scale } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';

const PAGE_END = 48;
/** How far the house stands up over the foot of the picture. */
const PANEL_LIFT = 110 * scale;
/** `NoPincodePanel` pads itself above its house. */
const PANEL_PAD = 24;

/**
 * One material's own page, and every seller who can deliver it here.
 *
 * It asks for this product alone, by its SKU code, from the endpoint the shelf
 * reads, so there is no second copy of a price and no catalogue to download.
 * The price on the card is the range across sellers; each seller's own is in
 * the list under it, cheapest first.
 *
 * No star rating: nothing in the API can write one, so every rating in the
 * catalogue today is seed data.
 */
export default function MaterialDetail() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { data, error, isPending, refetch } = useProduct(code);
  const group = data ? groupByProduct(data)[0] : undefined;
  // Sizes and grades sit above the main button, so a page that has them waits for them: the button must not jump.
  const hasOptions = (group?.product.group?.optionCount ?? 0) > 1;
  const options = useProductOptions(group && hasOptions ? group.product.skuCode : null);

  if (isPending || options.isLoading) {
    return (
      <Page>
        <ProductLoading />
      </Page>
    );
  }

  // A missing product and an unreachable server are different answers, and
  // "not found" is a lie when nobody managed to look.
  if (!group) {
    return (
      <Page tone={error ? undefined : 'materials'}>
        {error ? (
          <>
            <ScreenHeader leading="back" />
            <LoadProblem error={error} title="Couldn’t load this product" onRetry={() => void refetch()} />
          </>
        ) : (
          <ProductGone />
        )}
      </Page>
    );
  }

  return <Product group={group} />;
}

function Product({ group }: { group: GroupedProduct }) {
  const { pincode } = useLocation();
  const [isPickingPincode, setPickingPincode] = useState(false);
  const { product, offers, offerCount, sellerCount } = group;
  const enquiry = useEnquirySheet(`/material/${product.skuCode}`);
  const sellers = useProductSellers(product.skuCode, pincode, { unit: product.unit, gstRateBp: product.gstRateBp });
  const { kind } = sellers.state;
  // With nobody to show, the page is a house that says why.
  // The product's own count already says nobody has it, so the page does not change shape once the sellers answer.
  const isNobody = kind === 'none' || (kind === 'loading' && sellerCount === 0);
  const isLead = !MATERIALS_ORDERING && (kind === 'no-pincode' || isNobody);
  const enquire = (preselect?: string) =>
    enquiry.enquire({
      product: { skuCode: product.skuCode, name: product.name, unit: product.unit },
      ...(preselect ? { preselect } : {}),
    });
  // Not offered where no seller has it: there is nobody to ask.
  const enquireAll = !MATERIALS_ORDERING && canEnquire(pincode, sellerCount) ? () => enquire() : undefined;
  const setPincode = () => setPickingPincode(true);

  return (
    <Page tone="materials">
      {isLead ? (
        <Lead product={product} pincode={pincode} onSetPincode={setPincode} />
      ) : (
        <>
          <ProductGround product={product} />
          <ProductCard product={product} onEnquire={enquireAll} />
        </>
      )}

      <Sides>
        <ProductPhotoRow product={product} />
        {isLead ? (
          <>
            {/* A price that is known still shows; an unknown one is not called "on request". */}
            {product.priceRange ? <ProductPrice product={product} /> : null}
            <OptionPicker skuCode={product.skuCode} />
          </>
        ) : MATERIALS_ORDERING ? null : (
          <ProductSellers {...sellers} pincode={pincode} unit={product.unit} onEnquire={enquire} />
        )}
        <About product={product} />
        {MATERIALS_ORDERING ? <CartOffers offers={offers.filter(isBuyable)} sellerCount={offerCount} /> : null}
        <ProductDetails product={product} hasSpecification={packOf(product.unit, product.specification) === null} />
        <ReportProduct code={product.skuCode} />
      </Sides>

      <EnquireSheet {...enquiry.sheet} />
      <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />
    </Page>
  );
}

/** No pincode asks for one; a pincode nobody serves says so and offers our team, or another pincode. */
function Lead({ product, pincode, onSetPincode }: { product: Sku; pincode: string | null; onSetPincode: () => void }) {
  if (pincode === null) {
    return (
      <ProductLead product={product} lift={PANEL_LIFT + PANEL_PAD}>
        <NoPincodePanel onSetPincode={onSetPincode} />
      </ProductLead>
    );
  }
  return (
    <ProductLead product={product} lift={PANEL_LIFT}>
      <View style={styles.panel}>
        <HousePanel
          tone="materials"
          isOnColour
          icon="shop"
          hasLargeIcon
          title={`No seller near ${pincode} yet`}
          message="Nobody who serves your pincode sells this yet."
        >
          <Button label="Ask our team" onPress={() => router.push(`/material/${product.skuCode}/ask`)} />
          <Button label="Change pincode" variant="secondary" onPress={onSetPincode} />
        </HousePanel>
      </View>
    </ProductLead>
  );
}

function About({ product }: { product: Sku }) {
  // The steel page is drawn with "Specification".
  const title = product.category === 'steel' ? 'Specification' : aboutTitle(product.category);
  return <ProductFacts product={product} title={title} />;
}

const isBuyable = (offer: Sku) => offer.offerId !== null && offer.pricePaise !== null;

function Sides({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>{children}</View>;
}

function Page({ children, tone }: { children: ReactNode; tone?: SectionTone }) {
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
      <StatusBarCover isShown={isScrolled} tone={tone} />
    </>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  panel: { paddingHorizontal: pageEdge, paddingBottom: PANEL_PAD },
});
