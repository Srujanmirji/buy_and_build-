import { useMemo, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { formatINRRange } from '@buybuild/utils/formatters';
import { homeRows, type ShownCategory } from '@/features/catalogue/categoryList';
import { groupByProduct, mergeOptions, type ShelfCard } from '@/features/catalogue/grouping';
import { openMaterialSearch } from '@/features/catalogue/openMaterialSearch';
import { useCategories, useShelf } from '@/features/catalogue/useCatalogue';
import { RefreshError } from '@/features/estate/RefreshError';
import { useLocation } from '@/features/location/locationStore';
import { EnquireSheet, type EnquireTarget } from '@/features/marketplace/EnquireSheet';
import { HeroLoading } from '@/features/marketplace/HeroLoading';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { SellersNearYou } from '@/features/marketplace/SellersNearYou';
import { canEnquire } from '@/features/marketplace/enquiry';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { cardPrice, heroCard, oneOf } from '@/features/marketplace/productWords';
import { SectionHeader } from '@/features/navigation/SectionHeader';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { PhotoHero } from '@/features/ui/PhotoHero';
import { ProductTile } from '@/features/ui/ProductTile';
import { ScreenState } from '@/features/ui/ScreenState';
import { SearchPill } from '@/features/ui/SearchPill';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { pageEdge, refreshColors } from '@/lib/theme';

/** The design's photo: 620 high on a 412 wide phone. */
const PHOTO_RATIO = 620 / 412;

const photoOf = (card: ShelfCard) => imageUri(card.group.product.imageUrl, ASSET_BASE_URL);
const openCard = (card: ShelfCard) => router.push(`/material/${card.group.product.skuCode}`);
const useCards = (rows: Parameters<typeof groupByProduct>[0] | undefined) =>
  useMemo(() => mergeOptions(groupByProduct(rows ?? [])), [rows]);

/**
 * The Materials home: one product across the top, cement, and the way to every
 * other category. The whole catalogue, a page at a time, is Material search.
 */
export default function Materials() {
  const { pincode } = useLocation();
  const { isScrolled, scrolling } = useScrolled();
  const shelf = useShelf({ q: '', category: null });
  const cement = useShelf({ q: '', category: 'cement' });
  const categories = useCategories();
  const cards = useCards(shelf.data);
  const cementCards = useCards(cement.data);
  const hero = heroCard(cards, (card) => photoOf(card) !== null);
  // All three draw this page, so it waits for all three to answer or fail. `isFetched`, unlike
  // `isPending`, stays true while Try again runs, so the page is not swapped for the skeleton.
  const isWaiting = shelf.isPending || !cement.isFetched || !categories.isFetched;
  // Material search shares the shelf; a next page that failed there is not this page's problem.
  const failed = [shelf, cement, categories].find((each) => each.isLoadingError || each.isRefetchError);
  const [enquiry, setEnquiry] = useState<EnquireTarget | null>(null);
  const [isPickingPincode, setPickingPincode] = useState(false);

  const refresh = () => {
    void categories.refetch();
    void shelf.refetch();
    void cement.refetch();
  };

  const header = (isOnPhoto: boolean) => (
    <SectionHeader
      section="materials"
      place={pincode ? `Near ${pincode}` : 'Set your pincode'}
      placeHint="Change your pincode"
      onPickPlace={() => setPickingPincode(true)}
      isOnPhoto={isOnPhoto}
    />
  );
  const search = <SearchPill placeholder="Search cement, steel, tiles" onPress={() => openMaterialSearch('shop', { isTyping: true })} />;

  const content = (): ReactNode => {
    if (isWaiting) return <HeroLoading label="Loading materials" ratio={PHOTO_RATIO} top={header(true)} />;
    if (cards.length === 0) {
      return (
        <>
          {header(false)}
          {shelf.error ? (
            <LoadProblem error={shelf.error} title="Couldn’t load materials" onRetry={refresh} />
          ) : (
            <ScreenState
              kind="empty"
              title="Nothing here yet"
              message="No materials are listed yet. Pull down to check again."
            />
          )}
        </>
      );
    }
    return (
      <>
        {hero ? (
          <HeroProduct card={hero} pincode={pincode} top={header(true)} onEnquire={setEnquiry}>
            {search}
          </HeroProduct>
        ) : (
          // Nothing here has a photo, so no product leads.
          <>
            {header(false)}
            <View style={styles.searchAlone}>{search}</View>
          </>
        )}
        <View style={styles.sections}>
          {failed?.error ? <RefreshError message={failed.error.message} onRetry={refresh} /> : null}
          <Cement cards={cementCards.filter((card) => card.group.id !== hero?.group.id).slice(0, 2)} />
          <EverythingElse listed={categories.data ?? []} />
          {MATERIALS_ORDERING ? null : <SellersNearYou pincode={pincode} />}
        </View>
      </>
    );
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl {...refreshColors} refreshing={shelf.isRefetching} onRefresh={refresh} />}
      >
        {content()}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      <EnquireSheet target={enquiry} onClose={() => setEnquiry(null)} />
      <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />
    </>
  );
}

interface HeroProductProps {
  card: ShelfCard;
  pincode: string | null;
  top: ReactNode;
  onEnquire: (target: EnquireTarget) => void;
  children: ReactNode;
}

function HeroProduct({ card, pincode, top, onEnquire, children }: HeroProductProps) {
  const { product, sellerCount } = card.group;
  // Our own price has no seller behind it, so it does not claim one.
  const priceNote = sellerCount > 0 ? 'Prices from local sellers, incl. GST' : 'Estimated price, incl. GST';
  const noPriceNote = pincode === null ? 'Set your pincode to see prices near you' : undefined;
  return (
    <PhotoHero
      photo={photoOf(card)}
      ratio={PHOTO_RATIO}
      hasTopFade
      top={top}
      title={card.priceRange ? formatINRRange(card.priceRange) : 'Price on request'}
      titleUnit={card.priceRange ? oneOf(product.unit) : undefined}
      line={card.name}
      detail={card.priceRange ? priceNote : noPriceNote}
      noPhotoLabel="No photo"
      fallbackIcon="box"
      onPressPhoto={() => openCard(card)}
      photoLabel={`See ${card.name}`}
    >
      {!MATERIALS_ORDERING && canEnquire(pincode, sellerCount) ? (
        <Button
          label="Enquire now"
          onPress={() => onEnquire({ product: { skuCode: product.skuCode, name: product.name, unit: product.unit } })}
        />
      ) : null}
      {children}
    </PhotoHero>
  );
}

function Cement({ cards }: { cards: readonly ShelfCard[] }) {
  if (cards.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="Cement" action={{ onPress: () => openMaterialSearch('shop', { category: 'cement' }) }} />
      <View style={styles.tiles}>
        {cards.map((card) => (
          <ProductTile
            key={card.group.id}
            photo={photoOf(card)}
            name={card.name}
            {...cardPrice(card)}
            onPress={() => openCard(card)}
          />
        ))}
        {cards.length === 1 ? <View style={styles.half} /> : null}
      </View>
    </View>
  );
}

function EverythingElse({ listed }: { listed: readonly ShownCategory[] }) {
  const rows = homeRows(listed);
  if (rows.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="Everything else" variant="group" />
      <View style={styles.rows}>
        {rows.map(({ slug, name }) => (
          <DisclosureRow
            key={slug}
            title={name}
            size="large"
            onPress={() => openMaterialSearch('shop', { category: slug })}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingBottom: 40 },
  searchAlone: { paddingHorizontal: pageEdge, paddingTop: 12 },
  sections: { paddingHorizontal: pageEdge },
  section: { marginTop: 48 },
  tiles: { marginTop: 12, flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  rows: { marginTop: 4 },
});
