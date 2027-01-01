import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconRow } from '@/features/catalogue/IconRow';
import { TintCard } from '@/features/catalogue/TintCard';
import { useListedProducts } from '@/features/catalogue/useCatalogue';
import { RefreshError } from '@/features/estate/RefreshError';
import { useLocation } from '@/features/location/locationStore';
import { PincodeBox } from '@/features/location/PincodeBox';
import { BAR_HEIGHT, tabBarBottom } from '@/features/navigation/barMetrics';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { PullToRefresh } from '@/features/ui/PullToRefresh';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { UndoBar } from '@/features/ui/UndoBar';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { AskShopsSheet } from './AskShopsSheet';
import { keepPicked } from './enquiry';
import { ListItemCard } from './ListItemCard';
import { LoadProblem } from './LoadProblem';
import {
  MAX_ITEMS,
  arrange,
  isTheirs,
  keptPlan,
  listShops,
  listedProducts,
  removeItems,
  restoreList,
  setQuantity,
  startPlan,
  unsoldByPicked,
  type MaterialList,
  type ShopPlan,
} from './materialList';
import { PincodeSheet } from './PincodeSheet';
import { useEnquirySheet } from './useEnquirySheet';
import { materialListStore, useMaterialList } from './useMaterialList';

const PLACE = '/material-list';
/** Room for the Undo bar, so that it covers nothing at the end of the page. */
const UNDO_SPACE = 72;

const things = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export function MaterialListPage() {
  // Signing out starts the page afresh, so nothing typed or removed is left for the next person.
  const { signOutCount } = useSession();
  return <YourList key={signOutCount} />;
}

/** "Your list": what the buyer collected, and the one button that asks shops about it. */
function YourList() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const keyboard = useKeyboardInset();
  const { pincode } = useLocation();
  const { list, isRead } = useMaterialList();
  const codes = list.items.map(([code]) => code);
  const { data, error, refetch } = useListedProducts(codes);
  const enquiry = useEnquirySheet(PLACE);
  const [plan, setPlan] = useState<ShopPlan | null>(null);
  const [note, setNote] = useState<{ text: string; owner?: string } | null>(null);
  const [undo, setUndo] = useState<{
    words: string;
    before: MaterialList;
    plan: ShopPlan | null;
  } | null>(null);
  const [isPickingPincode, setPickingPincode] = useState(false);
  // The tab stays mounted, so the bar would still be there on the way back.
  useFocusEffect(useCallback(() => () => setUndo(null), []));

  const { products, withdrawn } = data
    ? listedProducts(list.items, data)
    : { products: [], withdrawn: [] };
  const found = data ? listShops(codes, data) : [];
  // Worked out when the sheet first opens for this place, and afterwards only trimmed.
  const kept = keptPlan(plan, pincode, list);
  // A guest's ticks and note become those of whoever signs in, and of nobody after that.
  if (list.owner && kept && !kept.owner) setPlan({ ...kept, owner: list.owner });
  if (list.owner && note && !note.owner) setNote({ ...note, owner: list.owner });
  const isOpen = enquiry.sheet.target !== null;
  if (isOpen && data && pincode && !kept) {
    const start = startPlan(pincode, found, list.shopIds, list.owner);
    setPlan({ ...start, picked: enquiry.sheet.restored?.chosen ?? start.picked });
  }
  const shops = kept ? arrange(kept, found) : found;
  const picked = kept ? keepPicked(kept.picked, shops) : [];

  const message =
    note && isTheirs(note.owner, list) ? note.text : (enquiry.sheet.restored?.message ?? '');

  const remove = (gone: readonly string[], words: string) => {
    setUndo({ words, before: list, plan });
    // An emptied list is a fresh start: the next one is not sent to the shops ticked for this one.
    if (codes.every((code) => gone.includes(code))) setPlan(null);
    void materialListStore.change((current) => removeItems(current, gone));
  };

  const ask = () => {
    if (pincode === null) {
      return (
        <View style={styles.block}>
          <PincodeBox
            title="Tell us where you are building"
            note="To see prices and the shops that can call you."
          />
        </View>
      );
    }
    if (found.length === 0) {
      return products.length === 0 ? null : (
        <View style={styles.block}>
          <TintCard icon="shop" title={`No shop near ${pincode} sells these yet`}>
            <Button label="Change pincode" onPress={() => setPickingPincode(true)} />
          </TintCard>
        </View>
      );
    }
    return (
      <OverlapCard>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>
          {`${things(found.length, 'shop')} near you ${found.length === 1 ? 'sells' : 'sell'} things on your list`}
        </Text>
        <View style={styles.block}>
          <Button
            label="Ask shops for a price"
            onPress={() => {
              setUndo(null);
              enquiry.enquire({});
            }}
          />
        </View>
        <Text style={[textStyles.note, styles.after, { color: c.muted }]}>
          Shops call you with a price. You pay nothing here.
        </Text>
      </OverlapCard>
    );
  };

  const body = () => {
    if (isRead && codes.length === 0) {
      return (
        <ScreenState
          kind="empty"
          icon="list"
          title="Nothing on your list yet"
          message="Add what you need, then ask up to 5 shops at once."
          action={{ label: 'Browse materials', onPress: () => router.navigate('/materials') }}
        />
      );
    }
    if (error && !data)
      return (
        <LoadProblem error={error} title="Couldn’t load your list" onRetry={() => void refetch()} />
      );
    return (
      <View style={styles.sides}>
        {pincode ? (
          <OverlapCard padding={6}>
            <IconRow
              icon="pin"
              title={`Near ${pincode}`}
              detail="Change pincode"
              onPress={() => setPickingPincode(true)}
            />
          </OverlapCard>
        ) : null}
        {error ? <RefreshError message={error.message} onRetry={() => void refetch()} /> : null}
        {data ? (
          <>
            {codes.length >= MAX_ITEMS ? (
              <Text
                style={[textStyles.note, styles.block, { color: c.ink }]}
              >{`Your list is full: ${MAX_ITEMS} products.`}</Text>
            ) : null}
            {withdrawn.length > 0 ? (
              <View style={styles.block}>
                <TintCard
                  icon="warning"
                  title={`${things(withdrawn.length, 'product')} ${withdrawn.length === 1 ? 'is' : 'are'} no longer listed`}
                >
                  <Button
                    label="Remove"
                    variant="secondary"
                    onPress={() =>
                      remove(withdrawn, `${things(withdrawn.length, 'product')} removed`)
                    }
                  />
                </TintCard>
              </View>
            ) : null}
            {products.map((product) => (
              <ListItemCard
                key={product.skuCode}
                product={product}
                pincode={pincode}
                onOpen={() => router.push(`/material/${product.skuCode}`)}
                onQuantity={(quantity) =>
                  void materialListStore.change((current) =>
                    setQuantity(current, product.skuCode, quantity),
                  )
                }
                onRemove={() => remove([product.skuCode], `${product.name} removed`)}
              />
            ))}
            {ask()}
          </>
        ) : (
          <LoadingSkeleton
            label="Loading your list"
            variant="row"
            count={Math.max(1, codes.length)}
          />
        )}
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Your list', headerShown: false }} />
      <ScreenHeader
        isPinned
        title="Your list"
        subtitle={
          codes.length > 0
            ? [things(codes.length, 'item'), pincode ? `near ${pincode}` : '']
                .filter(Boolean)
                .join(' ')
            : undefined
        }
        right={
          codes.length > 0 ? (
            <Button
              label="Clear"
              accessibilityLabel="Clear your list"
              variant="secondary"
              size="small"
              onPress={() => remove(codes, 'Your list is cleared')}
            />
          ) : null
        }
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        refreshControl={
          // With nothing listed there is nothing to ask for.
          <PullToRefresh onRefresh={async () => (codes.length > 0 ? refetch() : undefined)} />
        }
        style={{ marginBottom: keyboard }}
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace + (undo ? UNDO_SPACE : 0) }}
      >
        {body()}
      </ScrollView>
      {undo && isTheirs(undo.before.owner, list) ? (
        <View
          style={[
            styles.undo,
            {
              // Measured from the bar itself: `tabSpace` leaves out what an iPhone's scroll view adds.
              bottom: tabBarBottom(insets.bottom, process.env.EXPO_OS) + BAR_HEIGHT + 12,
              left: pageEdge + insets.left,
              right: pageEdge + insets.right,
            },
          ]}
        >
          <UndoBar
            message={undo.words}
            onAction={() => {
              void materialListStore.change((current) => restoreList(current, undo.before));
              setPlan(undo.plan);
              setUndo(null);
            }}
            onDismiss={() => setUndo(null)}
          />
        </View>
      ) : null}
      {/* Back from signing in with nothing loaded, the page's own "Try again" is what to show. */}
      {isOpen && !(error && !data) ? (
        <AskShopsSheet
          place={PLACE}
          pincode={pincode}
          items={list.items.filter(([code]) => !withdrawn.includes(code))}
          products={products}
          shops={shops}
          picked={picked}
          onPick={(next) => kept && setPlan({ ...kept, picked: next })}
          unsold={unsoldByPicked(products, data ?? [], picked)}
          message={message}
          onMessage={(text) => setNote({ text, owner: list.owner })}
          isLoading={!data}
          onClose={(isSent) => {
            if (isSent) {
              setPlan(null);
              setNote({ text: '' });
            }
            enquiry.sheet.onClose();
          }}
        />
      ) : null}
      <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sides: { paddingHorizontal: pageEdge },
  block: { marginTop: 12 },
  after: { marginTop: 10, textAlign: 'center' },
  undo: { position: 'absolute' },
});
