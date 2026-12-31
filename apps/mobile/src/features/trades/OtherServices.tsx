import { useState } from 'react';
import { AccessibilityInfo, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { useReduceMotion } from '@/lib/motion';
import { displayMaxScale, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { MAX_OTHER, toggleOther } from './businessForm';
import { otherKinds, type Kind } from './catalogue';
import { KindChips } from './KindChips';
import { tradeLabel } from './providerDisplay';

const FULL = `You have added all ${MAX_OTHER}. Remove one to add another.`;

interface OtherServicesProps {
  /** The business's main trade, or "" before one is chosen. */
  main: string;
  value: readonly string[];
  onChange: (next: string[]) => void;
  isDisabled: boolean;
}

/**
 * The form's row for the other work a business does, and the page it opens.
 * Ticks go straight into the form; the form's own button sends them.
 */
export function OtherServices(props: OtherServicesProps) {
  const c = useColors();
  const isReduced = useReduceMotion();
  const [isOpen, setOpen] = useState(false);
  const { main, value, isDisabled } = props;
  const groups = otherKinds(main);
  // A trade with nothing beside it in its groups has nothing to ask.
  // Not while it is open: removing the last one there must not take the page away.
  if (groups.length === 0 && value.length === 0 && !isOpen) return null;

  // As the list being ticked words it: "Electrical contractors" under contractors.
  const words = new Map(
    groups.flatMap((group) => group.kinds.map((kind) => [kind.slug, kind.label])),
  );
  const nameOf = (slug: string) => words.get(slug) ?? tradeLabel(slug);
  const close = () => setOpen(false);

  return (
    <View style={[styles.row, { backgroundColor: c.page }]}>
      <DisclosureRow
        title="Other services you also do"
        subtitle={
          value.length === 0 ? 'People also find you under each one' : value.map(nameOf).join(', ')
        }
        value={value.length === 0 ? 'Add' : `${value.length} of ${MAX_OTHER}`}
        onPress={() => {
          if (!isDisabled) setOpen(true);
        }}
      />
      <Modal
        visible={isOpen}
        animationType={isReduced ? 'fade' : 'slide'}
        onRequestClose={close}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <Page {...props} groups={groups} nameOf={nameOf} onClose={close} />
      </Modal>
    </View>
  );
}

interface PageProps extends OtherServicesProps {
  groups: ReturnType<typeof otherKinds>;
  nameOf: (slug: string) => string;
  onClose: () => void;
}

function Page({ main, value, onChange, groups, nameOf, onClose }: PageProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { isScrolled, scrolling } = useScrolled();
  const isFull = value.length >= MAX_OTHER;
  const toggle = (slug: string) => {
    if (isFull && !value.includes(slug)) AccessibilityInfo.announceForAccessibility(FULL);
    else onChange(toggleOther(value, slug));
  };
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]} accessibilityViewIsModal>
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.page}
        // A tick adds a chip to the card above: the groups (child 2) stay under the finger.
        maintainVisibleContentPosition={{ minIndexForVisible: 2 }}
      >
        <ScreenHeader
          leading="back"
          onLeading={onClose}
          title="What else do you do?"
          subtitle={`Your main trade is ${tradeLabel(main)}. People also find you under each service you add.`}
        />
        <View style={sides}>
          <OverlapCard>
            <View style={styles.card}>
              <View style={styles.count}>
                <Text
                  style={[textStyles.title, { color: c.ink }]}
                  maxFontSizeMultiplier={displayMaxScale}
                >
                  {value.length} of {MAX_OTHER}
                </Text>
                <Text style={[textStyles.bodySmall, { color: c.ink }]}>services added</Text>
              </View>
              {/* The count above says it; these only draw it. */}
              <View
                style={styles.pips}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                {Array.from({ length: MAX_OTHER }, (_, index) => (
                  <View
                    key={index}
                    style={[
                      styles.pip,
                      { backgroundColor: index < value.length ? c.accent : c.tint },
                    ]}
                  />
                ))}
              </View>
              {value.length > 0 ? (
                <View style={styles.chips}>
                  {value.map((slug) => (
                    <Chip
                      key={slug}
                      label={nameOf(slug)}
                      role="checkbox"
                      isSelected
                      onPress={() => toggle(slug)}
                    />
                  ))}
                </View>
              ) : null}
              {isFull ? <Text style={[textStyles.note, { color: c.ink }]}>{FULL}</Text> : null}
            </View>
          </OverlapCard>
        </View>
        <View style={sides} collapsable={false}>
          {groups.map((group) => (
            <Add
              key={group.name}
              name={group.name}
              kinds={group.kinds}
              value={value}
              onToggle={toggle}
            />
          ))}
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      <StickyAction>
        <Button label="Done" onPress={onClose} />
      </StickyAction>
    </View>
  );
}

interface AddProps {
  name: string;
  kinds: readonly Kind[];
  value: readonly string[];
  onToggle: (slug: string) => void;
}

/** One group's other kinds. */
function Add({ name, kinds, value, onToggle }: AddProps) {
  return (
    <View style={styles.add}>
      <SectionTitle title={`Add more from ${name.charAt(0).toLowerCase()}${name.slice(1)}`} />
      <KindChips
        kinds={kinds}
        role="checkbox"
        isOn={(slug) => value.includes(slug)}
        onPress={onToggle}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  screen: { flex: 1 },
  page: { paddingBottom: 32 },
  card: { gap: 14 },
  count: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  pips: { flexDirection: 'row', gap: 6 },
  pip: { flex: 1, height: 8, borderRadius: radius.pill },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  add: { marginTop: 20, gap: 12 },
});
