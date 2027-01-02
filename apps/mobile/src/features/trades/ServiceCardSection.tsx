import { Fragment, useRef, useState, type Ref } from 'react';
import { router } from 'expo-router';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { allOf } from '@buybuild/contracts/trade-labels';
import { Icon } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { minTouch, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { ServiceCard, ServiceCardSection as Section } from './serviceCards';

const GAP = 10;
const BORDER = 1;
const PANEL_PADDING = 8;
const POINTER = 14;

/** Three to a row, fewer when the words need the room: `roomy` is the largest text three still hold. */
function perRow(width: number, fontScale: number, roomy: number): number {
  if (fontScale > 1.6) return 1;
  return fontScale > roomy || width < 340 ? 2 : 3;
}

interface SectionProps {
  section: Section;
  /** The "show every area" choice, carried to the trade page. */
  all: string;
}

/**
 * One section of the website's Services page. A card with services to choose from
 * opens them in a panel under the section's cards, pointing at the card; tapping it
 * again or Collapse closes the panel. Any other card goes straight to its list.
 */
export function ServiceCardSection({ section, all }: SectionProps) {
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const openCard = useRef<View>(null);

  const columns = perRow(width, fontScale, 1.1);
  // "Waterproofing" only just fits a third of the panel.
  const choiceColumns = perRow(width, fontScale, 1);
  const room = width - insets.left - insets.right - 2 * pageEdge;
  // Rounded down, or a fraction of a pixel sends the last one to the next row.
  const side = (space: number, count: number) => Math.floor((space - GAP * (count - 1)) / count);
  const cardWidth = side(room, columns);

  const openIndex = section.cards.findIndex((card) => card.slug === openSlug);
  const open = section.cards[openIndex];
  // Under the last card, as on the website. One to a row that is a long way down: under its own card.
  const panelAfter = columns === 1 ? openIndex : section.cards.length - 1;
  const go = (card: ServiceCard, id: string) =>
    card.isExpert
      ? router.push({ pathname: '/experts', params: { type: id, all } })
      : router.push({ pathname: '/trades/[trade]', params: { trade: id, all } });
  const collapse = () => {
    const card = openCard.current;
    setOpenSlug(null);
    // The button goes with the panel, so a screen reader is taken back to the card.
    if (card) AccessibilityInfo.sendAccessibilityEvent(card, 'focus');
  };

  return (
    <View style={styles.section}>
      <SectionTitle title={section.name} note={`${section.cards.length} categories`} />
      <View style={styles.grid}>
        {section.cards.map((card, index) => {
          const isOpen = card === open;
          const hasChoices = card.choices.length > 0;
          return (
            <Fragment key={card.slug}>
              <CategoryCard
                ref={isOpen ? openCard : undefined}
                card={card}
                width={cardWidth}
                isOpen={hasChoices ? isOpen : undefined}
                onPress={() =>
                  hasChoices ? setOpenSlug(isOpen ? null : card.slug) : go(card, card.whole)
                }
              />
              {open && index === panelAfter ? (
                <ServicePanel
                  card={open}
                  width={room}
                  pointerAt={(openIndex % columns) * (cardWidth + GAP) + cardWidth / 2}
                  choiceWidth={side(room - 2 * (PANEL_PADDING + BORDER), choiceColumns)}
                  onOpen={(id) => go(open, id)}
                  onCollapse={collapse}
                />
              ) : null}
            </Fragment>
          );
        })}
      </View>
    </View>
  );
}

interface CategoryCardProps {
  ref?: Ref<View>;
  card: ServiceCard;
  width: number;
  /** Left out for a card that goes straight to its list. */
  isOpen?: boolean;
  onPress: () => void;
}

function CategoryCard({ ref, card, width, isOpen, onPress }: CategoryCardProps) {
  const c = useColors();
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={card.name}
      accessibilityState={isOpen === undefined ? undefined : { expanded: isOpen }}
      style={({ pressed }) => [
        styles.card,
        { width, backgroundColor: c.page, borderColor: c.line },
        isOpen && { backgroundColor: c.tint, borderColor: c.accent },
        pressed && styles.pressed,
      ]}
    >
      <Icon name={card.icon} size={26} color={c.accent} />
      <Text style={[textStyles.noteStrong, styles.centred, { color: c.ink }]}>{card.name}</Text>
      {isOpen === undefined ? null : (
        <Icon name="chevronDown" size={14} color={isOpen ? c.accent : c.muted} />
      )}
    </Pressable>
  );
}

interface PanelProps {
  card: ServiceCard;
  width: number;
  /** The middle of the open card, from the panel's left edge. */
  pointerAt: number;
  choiceWidth: number;
  onOpen: (id: string) => void;
  onCollapse: () => void;
}

function ServicePanel({ card, width, pointerAt, choiceWidth, onOpen, onCollapse }: PanelProps) {
  const c = useColors();
  const colors = { backgroundColor: c.tint, borderColor: c.accent };
  return (
    <View style={[styles.panel, colors, { width }]}>
      <View style={[styles.pointer, colors, { left: pointerAt - POINTER / 2 - BORDER }]} />
      <View>
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          {card.name}
        </Text>
        <Text style={[textStyles.body, { color: c.muted }]}>
          Choose the kind of service you need.
        </Text>
      </View>
      <View style={styles.actions}>
        <TextLink label={allOf(card.name)} onPress={() => onOpen(card.whole)} />
        <Pressable
          onPress={onCollapse}
          accessibilityRole="button"
          accessibilityLabel="Collapse services"
          accessibilityState={{ expanded: true }}
          style={({ pressed }) => [
            styles.collapse,
            { backgroundColor: c.page, borderColor: c.line },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[textStyles.label, { color: c.ink }]}>Collapse</Text>
          <View style={styles.up}>
            <Icon name="chevronDown" size={16} color={c.accent} />
          </View>
        </Pressable>
      </View>
      <View style={styles.grid}>
        {card.choices.map(({ id, label, icon }) => (
          <Pressable
            key={id}
            onPress={() => onOpen(id)}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={({ pressed }) => [
              styles.choice,
              { width: choiceWidth, backgroundColor: c.page, borderColor: c.line },
              pressed && styles.pressed,
            ]}
          >
            <Icon name={icon} size={26} color={c.accent} />
            <Text style={[textStyles.noteStrong, { color: c.ink }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  card: {
    minHeight: 92,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderWidth: BORDER,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  centred: { textAlign: 'center' },
  panel: {
    // Room for the pointer, as on the website.
    marginTop: 12,
    gap: 12,
    padding: PANEL_PADDING,
    borderWidth: BORDER,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  pointer: {
    position: 'absolute',
    top: -(POINTER / 2) - BORDER,
    width: POINTER,
    height: POINTER,
    borderTopWidth: BORDER,
    borderLeftWidth: BORDER,
    transform: [{ rotate: '45deg' }],
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16 },
  collapse: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: minTouch,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: BORDER,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  up: { transform: [{ rotate: '180deg' }] },
  choice: {
    minHeight: 78,
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 5,
    borderWidth: BORDER,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  pressed: { opacity: 0.75 },
});
