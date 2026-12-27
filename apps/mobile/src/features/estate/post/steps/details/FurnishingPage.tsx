import { useEffect, useRef, useState, type Ref } from 'react';
import { AccessibilityInfo, Modal, Pressable, ScrollView, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import { FURNISHING_ITEMS, FURNISHING_ITEM_MAX } from '@buybuild/utils/listing-form/furnishing-items';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { useReduceMotion } from '@/lib/motion';
import { displayMaxScale, minTouch, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { withItemCount } from '../../../listingDisplay';
import { FieldError, type FieldsProps } from '../../fields';
import { TipCard } from '../../parts';
import { furnishingNeed } from '../../stepPlan';
import { WizardHeader } from '../../WizardHeader';

type Item = (typeof FURNISHING_ITEMS)[number];

/** Where a screen reader goes when the last of an item is taken away. */
const ADD_MORE = 'add-more';

interface FurnishingPageProps extends FieldsProps {
  isVisible: boolean;
  onClose: () => void;
}

/**
 * What comes with a furnished home, as its own page over the step: what is
 * counted in cards, the rest a tap away. Changes are kept as they are made.
 */
export function FurnishingPage({ isVisible, onClose, ...fields }: FurnishingPageProps) {
  const c = useColors();
  const isReduced = useReduceMotion();
  const { isScrolled, scrolling } = useScrolled();
  const { draft, errors, update } = fields;
  const need = furnishingNeed(draft);
  const countOfItem = (item: Item) => draft.furnishingItems[item.value] ?? 0;
  const counted = FURNISHING_ITEMS.filter((item) => countOfItem(item) > 0);
  // A counted item moves between the cards and the list under them, so a screen reader is sent after it.
  const nodes = useRef(new Map<string, Text | null>());
  const [focusOn, setFocusOn] = useState<{ key: string } | null>(null);
  useEffect(() => {
    if (!focusOn) return;
    const handle = findNodeHandle(nodes.current.get(focusOn.key) ?? null);
    if (handle !== null) AccessibilityInfo.setAccessibilityFocus(handle);
    // The count too: a card just added may not be drawn until the draft has it.
  }, [focusOn, counted.length]);
  const setCount = (item: Item, count: number) => {
    update({ furnishingItems: withItemCount(draft.furnishingItems, item.value, count) });
    const wasCounted = countOfItem(item) > 0;
    if (wasCounted === count > 0) return;
    AccessibilityInfo.announceForAccessibility(count > 0 ? `${item.label}, ${count}` : `${item.label} removed`);
    setFocusOn({ key: count > 0 ? item.value : ADD_MORE });
  };
  const isHome = draft.category === 'residential';
  const keeps = draft.purpose === 'sale' ? 'buyer will keep' : 'tenant will get';

  return (
    <Modal visible={isVisible} animationType={isReduced ? 'fade' : 'slide'} onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.screen, { backgroundColor: c.surface }]} accessibilityViewIsModal>
        <ScrollView {...scrolling} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
          {/* Close returns to the step: what was counted is already kept. */}
          <WizardHeader bar="What comes with it" barNote="Step 3, furnishing" onClose={onClose} title="Count what stays" lead={`Only add things the ${keeps}.`} />
          <View style={styles.body}>
            {need ? (
              <TipCard icon={need.isMet ? 'check' : 'info'} tone={need.isMet ? 'good' : 'tint'} title={pickedLine(need.picked)}>
                {need.hint}
              </TipCard>
            ) : null}
            {counted.length > 0 ? (
              <>
                <View style={styles.title}>
                  <SectionTitle title={isHome ? 'In your home' : 'In your space'} />
                </View>
                <View style={styles.cards}>
                  {counted.map((item) => (
                    <ItemCard
                      key={item.value}
                      ref={(node) => {
                        nodes.current.set(item.value, node);
                      }}
                      item={item}
                      count={countOfItem(item)}
                      onChange={(count) => setCount(item, count)}
                    />
                  ))}
                  <View style={[styles.card, styles.note, { borderColor: c.controlLine }]}>
                    <Icon name="info" size={18} color={c.ink} />
                    <Text style={[textStyles.caption, { color: c.muted }]}>Take one down to 0 to remove it</Text>
                  </View>
                </View>
              </>
            ) : null}
            <FieldError message={errors.furnishingItems} />
            <Text
              ref={(node) => {
                nodes.current.set(ADD_MORE, node);
              }}
              style={[textStyles.titleSmall, styles.title, { color: c.ink }]}
              accessibilityRole="header"
            >
              {counted.length > 0 ? 'Add more' : 'Tap what stays'}
            </Text>
            <View style={styles.list}>
              {FURNISHING_ITEMS.filter((item) => countOfItem(item) <= 0).map((item) => (
                <Pressable
                  key={item.value}
                  onPress={() => setCount(item, 1)}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${item.label}`}
                  style={({ pressed }) => [styles.add, { borderColor: c.controlLine, backgroundColor: c.page }, pressed && styles.pressed]}
                >
                  <Icon name="plus" size={18} color={c.ink} />
                  <Text style={[textStyles.labelSmall, { color: c.ink }]}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={[textStyles.caption, { color: c.muted }]}>You can add up to {FURNISHING_ITEM_MAX} of each.</Text>
          </View>
        </ScrollView>
        <StatusBarCover isShown={isScrolled} />
        <StickyAction>
          <Button label="Done" onPress={onClose} />
        </StickyAction>
      </View>
    </Modal>
  );
}

interface ItemCardProps {
  item: Item;
  count: number;
  onChange: (count: number) => void;
  /** On the item's name, so a screen reader can be sent to a card just added. */
  ref: Ref<Text>;
}

function ItemCard({ item, count, onChange, ref }: ItemCardProps) {
  const c = useColors();
  const step = (by: 1 | -1) => (
    <Pressable
      onPress={() => onChange(count + by)}
      disabled={count + by > FURNISHING_ITEM_MAX}
      accessibilityRole="button"
      accessibilityLabel={`${by > 0 ? 'More' : 'Fewer'}: ${item.label}, ${count} now`}
      style={({ pressed }) => [styles.step, pressed && styles.pressed]}
    >
      <Icon name={by > 0 ? 'plus' : 'minus'} size={20} color={count + by > FURNISHING_ITEM_MAX ? c.muted : c.ink} />
    </Pressable>
  );
  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <Text ref={ref} style={[textStyles.rowTitle, { color: c.ink }]}>
        {item.label}
      </Text>
      <View style={[styles.steps, { backgroundColor: c.tint }]}>
        {step(-1)}
        <Text style={[textStyles.rowTitle, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale} accessibilityLiveRegion="polite">
          {count}
        </Text>
        {step(1)}
      </View>
    </View>
  );
}

const pickedLine = (kinds: number): string => (kinds === 0 ? 'Nothing picked yet' : kinds === 1 ? '1 kind of thing picked' : `${kinds} kinds of things picked`);

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 40 },
  body: { paddingHorizontal: pageEdge, gap: 12 },
  title: { marginTop: 8 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // Two across, one where large text leaves no room for the buttons.
  card: { flexGrow: 1, flexBasis: '44%', minWidth: 140, padding: 12, gap: 10, justifyContent: 'space-between', borderRadius: radius.card, borderCurve: 'continuous' },
  note: { borderWidth: 1, justifyContent: 'center', gap: 6 },
  steps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radius.pill, borderCurve: 'continuous' },
  step: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  list: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  add: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderWidth: 1, borderRadius: radius.pill, borderCurve: 'continuous' },
  pressed: { opacity: 0.6 },
});
