import { useEffect, useRef, useState, type Ref } from 'react';
import { AccessibilityInfo, Modal, Pressable, ScrollView, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import type { FurnishingItems } from '@buybuild/contracts/types';
import { FURNISHING_ITEMS, FURNISHING_ITEM_MAX } from '@buybuild/utils/listing-form/furnishing-items';
import { postSteps } from '@buybuild/utils/listing-form/post-property';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { useReduceMotion } from '@/lib/motion';
import { displayMaxScale, minTouch, pageEdge, radius, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { withItemCount } from '../../../listingDisplay';
import { FieldError, type FieldsProps } from '../../fields';
import { furnishingNeed } from '../../stepPlan';
import { WizardHeader } from '../../WizardHeader';

const ICONS: Record<keyof FurnishingItems, IconName> = {
  fan: 'fan',
  light: 'bulb',
  ac: 'airConditioner',
  bed: 'bed',
  wardrobe: 'wardrobe',
  tv: 'tv',
  fridge: 'fridge',
  washing_machine: 'washingMachine',
  geyser: 'geyser',
  sofa: 'sofa',
  dining_table: 'diningTable',
  modular_kitchen: 'kitchen',
  chimney: 'chimney',
  microwave: 'microwave',
  water_purifier: 'water',
  exhaust_fan: 'exhaustFan',
  curtains: 'curtains',
  gas_stove: 'stove',
};

/** How far the counted tiles reach up into the tinted header. */
const LIFT = 88;

type Item = (typeof FURNISHING_ITEMS)[number];

/** Where a screen reader goes when the last of an item is taken away. */
const ADD_MORE = 'add-more';

/** Two to a row. A short last row keeps its columns: the other place is left empty. */
const inPairs = (items: readonly Item[]) => Array.from({ length: Math.ceil(items.length / 2) }, (_, row) => items.slice(row * 2, row * 2 + 2));

interface FurnishingPageProps extends FieldsProps {
  isVisible: boolean;
  onClose: () => void;
}

/**
 * What comes with a furnished home, as its own page over the step: what is
 * counted as big tiles, the rest a tap away. Changes are kept as they are made.
 */
export function FurnishingPage({ isVisible, onClose, ...fields }: FurnishingPageProps) {
  const c = useColors();
  const isReduced = useReduceMotion();
  const { isScrolled, scrolling } = useScrolled();
  const { draft, errors, update } = fields;
  const need = furnishingNeed(draft);
  const countOfItem = (item: Item) => draft.furnishingItems[item.value] ?? 0;
  const counted = FURNISHING_ITEMS.filter((item) => countOfItem(item) > 0);
  const lift = counted.length > 0 ? LIFT : 0;
  // A counted item moves between the tiles and the list under them, so a screen reader is sent after it.
  const nodes = useRef(new Map<string, Text | null>());
  const [focusOn, setFocusOn] = useState<{ key: string } | null>(null);
  useEffect(() => {
    if (!focusOn) return;
    const handle = findNodeHandle(nodes.current.get(focusOn.key) ?? null);
    if (handle !== null) AccessibilityInfo.setAccessibilityFocus(handle);
    // The count too: a tile just added may not be drawn until the draft has it.
  }, [focusOn, counted.length]);
  const setCount = (item: Item, count: number) => {
    update({ furnishingItems: withItemCount(draft.furnishingItems, item.value, count) });
    const wasCounted = countOfItem(item) > 0;
    if (wasCounted === count > 0) return;
    AccessibilityInfo.announceForAccessibility(count > 0 ? `${item.label}, ${count}` : `${item.label} removed`);
    setFocusOn({ key: count > 0 ? item.value : ADD_MORE });
  };
  const steps = postSteps(draft);
  const step = steps.indexOf('details') + 1;
  const where = draft.category === 'residential' ? 'the home' : 'it';

  return (
    <Modal visible={isVisible} animationType={isReduced ? 'fade' : 'slide'} onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.screen, { backgroundColor: c.page }]} accessibilityViewIsModal>
        <ScrollView {...scrolling} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
          <WizardHeader
            title="What comes with it"
            lead={need ? `${need.hint} ${need.picked} picked so far.` : `Optional. Count what stays with ${where}.`}
            step={step}
            total={steps.length}
            overlap={lift}
            // Back and Close both return to the step: what was counted is already kept.
            onBack={onClose}
            onClose={onClose}
          />
          <View style={styles.body}>
            {counted.length > 0 ? (
              <View style={[styles.counted, { marginTop: -lift }]}>
                {inPairs(counted).map((pair) => (
                  <View key={pair[0]?.value} style={[styles.pair, styles.tiles]}>
                    {pair.map((item) => (
                      <ItemTile key={item.value} ref={(node) => {
                          nodes.current.set(item.value, node);
                        }}
                        item={item} count={countOfItem(item)} onChange={(count) => setCount(item, count)} />
                    ))}
                    {pair.length === 1 ? <View style={styles.empty} /> : null}
                  </View>
                ))}
              </View>
            ) : null}
            <FieldError message={errors.furnishingItems} />
            <Text
              ref={(node) => {
                nodes.current.set(ADD_MORE, node);
              }}
              style={[textStyles.heading, styles.heading, { color: c.ink }]}
              accessibilityRole="header"
            >
              Tap to add more
            </Text>
            <View style={styles.list}>
              {inPairs(FURNISHING_ITEMS.filter((item) => countOfItem(item) <= 0)).map((pair) => (
                <View key={pair[0]?.value} style={styles.pair}>
                  {pair.map((item) => (
                    <Pressable
                      key={item.value}
                      onPress={() => setCount(item, 1)}
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${item.label}`}
                      style={({ pressed }) => [styles.add, { borderColor: c.controlLine }, pressed && styles.pressed]}
                    >
                      <Icon name={ICONS[item.value]} size={24} color={c.ink} />
                      <Text style={[textStyles.labelSmall, styles.addLabel, { color: c.ink }]}>{item.label}</Text>
                      <Icon name="plus" size={20} color={c.muted} />
                    </Pressable>
                  ))}
                  {pair.length === 1 ? <View style={styles.empty} /> : null}
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
        <StatusBarCover isShown={isScrolled} tone="properties" />
        <StickyAction>
          <Button label="Done" onPress={onClose} />
        </StickyAction>
      </View>
    </Modal>
  );
}

interface ItemTileProps {
  item: Item;
  count: number;
  onChange: (count: number) => void;
  /** On the item's name, so a screen reader can be sent to a tile just added. */
  ref: Ref<Text>;
}

function ItemTile({ item, count, onChange, ref }: ItemTileProps) {
  const c = useColors();
  const step = (by: 1 | -1) => (
    <Pressable
      onPress={() => onChange(count + by)}
      disabled={count + by > FURNISHING_ITEM_MAX}
      accessibilityRole="button"
      accessibilityLabel={`${by > 0 ? 'More' : 'Fewer'}: ${item.label}, ${count} now`}
      style={({ pressed }) => [styles.step, { backgroundColor: c.propertiesPale }, pressed && styles.pressed]}
    >
      <Icon name={by > 0 ? 'plus' : 'minus'} size={24} color={count + by > FURNISHING_ITEM_MAX ? c.muted : c.ink} />
    </Pressable>
  );
  return (
    <View style={[styles.tile, { backgroundColor: c.page }]}>
      <View style={styles.top}>
        <Icon name={ICONS[item.value]} size={34} color={c.ink} />
        <Text style={[textStyles.display, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale} accessibilityLiveRegion="polite">
          {count}
        </Text>
      </View>
      <Text ref={ref} style={[textStyles.rowTitle, styles.name, { color: c.ink }]}>
        {item.label}
      </Text>
      <View style={styles.steps}>
        {step(-1)}
        {step(1)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 40 },
  body: { paddingHorizontal: pageEdge },
  counted: { gap: 12 },
  list: { gap: 8 },
  pair: { flexDirection: 'row', gap: 8 },
  tiles: { gap: 12 },
  empty: { flex: 1 },
  heading: { marginTop: 30, marginBottom: 12 },
  tile: { flex: 1, padding: 16, borderRadius: radius.card, borderCurve: 'continuous', boxShadow: shadows.card },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { marginTop: 6, marginBottom: 14 },
  steps: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  step: { flex: 1, maxWidth: 52, height: minTouch, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  add: {
    flex: 1,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
  addLabel: { flex: 1 },
  pressed: { transform: [{ scale: 0.97 }] },
});
