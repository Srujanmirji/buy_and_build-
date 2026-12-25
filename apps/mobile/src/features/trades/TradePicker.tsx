import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { useReduceMotion } from '@/lib/motion';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import {
  TRADE_SECTIONS,
  findKinds,
  groupsWith,
  type Kind,
  type TradeGroup,
  type TradeSection,
} from './catalogue';
import { ChoiceGrid, ChoiceTile } from './ChoiceTile';
import { tradeLabel } from './providerDisplay';
import { tradeCrop, tradeIcon, tradePicture } from './tradePhotos';

/** How far the chosen trade's card reaches up over the header. */
const LIFT = 56;

interface TradePickerProps {
  isVisible: boolean;
  /** The trade chosen so far, or "". */
  value: string;
  onClose: () => void;
  onUse: (slug: string) => void;
}

/** Every kind of work a business can be listed under, over the listing form. */
export function TradePicker({ isVisible, ...body }: TradePickerProps) {
  const isReduced = useReduceMotion();
  return (
    <Modal
      visible={isVisible}
      animationType={isReduced ? 'fade' : 'slide'}
      onRequestClose={body.onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* Drawn only while open, so each opening starts from the form's trade. */}
      <Picker {...body} />
    </Modal>
  );
}

const holding = (slug: string): TradeSection | undefined => {
  const group = groupsWith(slug)[0];
  return TRADE_SECTIONS.find((section) => group !== undefined && section.groups.includes(group));
};

function Picker({ value, onClose, onUse }: Omit<TradePickerProps, 'isVisible'>) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { isScrolled, scrolling } = useScrolled();
  // Android's footer rides its own keyboard; iPhone's needs the whole page lifted.
  const cover = useKeyboardCover();
  const lifted = process.env.EXPO_OS === 'ios' ? cover : 0;
  const [picked, setPicked] = useState(value);
  const [words, setWords] = useState('');
  const [sectionName, setSectionName] = useState((holding(value) ?? TRADE_SECTIONS[0])?.name ?? '');
  const section = TRADE_SECTIONS.find((each) => each.name === sectionName);
  const isSearching = words.trim() !== '';
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View
      style={[styles.screen, { backgroundColor: c.page, paddingBottom: lifted }]}
      accessibilityViewIsModal
    >
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.page}
      >
        <ScreenHeader
          leading="close"
          onLeading={onClose}
          title="What work do you do?"
          subtitle="Pick the one you do most."
          tone="services"
          overlap={picked ? LIFT : 0}
        >
          <SearchPill value={words} onChangeText={setWords} placeholder="Search every trade" />
        </ScreenHeader>
        <View style={sides}>
          {picked ? <Chosen slug={picked} /> : null}
          {isSearching ? (
            <Found words={words.trim()} picked={picked} onPick={setPicked} />
          ) : (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                style={styles.chips}
                contentContainerStyle={[styles.chipRow, sides]}
                accessibilityLabel="Kind of trade"
              >
                {TRADE_SECTIONS.map(({ name }) => (
                  <Chip
                    key={name}
                    label={name}
                    isSelected={name === sectionName}
                    onPress={() => setSectionName(name)}
                  />
                ))}
              </ScrollView>
              {section ? (
                <Groups key={section.name} section={section} picked={picked} onPick={setPicked} />
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="services" />
      <StickyAction isLifted={lifted > 0}>
        <Button
          label={picked ? `Use ${tradeLabel(picked)}` : 'Choose a trade'}
          onPress={() => onUse(picked)}
          disabled={!picked}
        />
      </StickyAction>
    </View>
  );
}

function Chosen({ slug }: { slug: string }) {
  const c = useColors();
  const picture = tradePicture(slug);
  return (
    <OverlapCard lift={LIFT} padding={14}>
      <View
        style={styles.chosen}
        accessible
        accessibilityLabel={`Your trade now: ${tradeLabel(slug)}`}
      >
        <View style={styles.thumb}>
          <Photo
            source={picture}
            crop={tradeCrop(picture)}
            fallbackIcon={tradeIcon(slug)}
            iconSize={32}
          />
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.note, { color: c.muted }]}>Your trade now</Text>
          <Text style={[textStyles.titleSmall, { color: c.ink }]}>{tradeLabel(slug)}</Text>
        </View>
        <View style={[styles.tick, { backgroundColor: c.ink }]}>
          <Icon name="check" size={20} color={c.onInk} />
        </View>
      </View>
    </OverlapCard>
  );
}

interface PickProps {
  picked: string;
  onPick: (slug: string) => void;
}

function Kinds({ kinds, picked, onPick }: PickProps & { kinds: readonly Kind[] }) {
  return (
    <ChoiceGrid>
      {kinds.map((kind) => (
        <ChoiceTile
          key={kind.slug}
          label={kind.label}
          isOn={kind.slug === picked}
          onPress={() => onPick(kind.slug)}
        />
      ))}
    </ChoiceGrid>
  );
}

function Found({ words, ...pick }: PickProps & { words: string }) {
  const c = useColors();
  const found = findKinds(words);
  return (
    <View style={styles.found}>
      <Text
        style={[textStyles.heading, { color: c.ink }]}
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
      >
        {found.length === 0
          ? `No trade matches “${words}”`
          : `${found.length} ${found.length === 1 ? 'trade' : 'trades'}`}
      </Text>
      {found.length === 0 ? (
        <Text style={[textStyles.body, { color: c.muted }]}>
          Try another word, such as plumber or cleaning.
        </Text>
      ) : (
        <Kinds kinds={found} {...pick} />
      )}
    </View>
  );
}

/** One section: groups that open to their kinds, then the groups that are one kind each. */
function Groups({ section, picked, onPick }: PickProps & { section: TradeSection }) {
  const several = section.groups.filter((group) => group.kinds.length > 1);
  const single = section.groups.flatMap((group) => (group.kinds.length === 1 ? group.kinds : []));
  // The group holding the chosen trade starts open, else the first.
  const [open, setOpen] = useState<readonly string[]>(() => {
    const first =
      several.find((group) => group.kinds.some((kind) => kind.slug === picked)) ?? several[0];
    return first ? [first.slug] : [];
  });
  const toggle = (slug: string) =>
    setOpen((now) => (now.includes(slug) ? now.filter((each) => each !== slug) : [...now, slug]));
  return (
    <View style={styles.groups}>
      {several.map((group) => (
        <Group
          key={group.slug}
          group={group}
          isOpen={open.includes(group.slug)}
          onToggle={() => toggle(group.slug)}
        >
          <Kinds kinds={group.kinds} picked={picked} onPick={onPick} />
        </Group>
      ))}
      {single.length > 0 ? <Kinds kinds={single} picked={picked} onPick={onPick} /> : null}
    </View>
  );
}

interface GroupProps {
  group: TradeGroup;
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function Group({ group, isOpen, onToggle, children }: GroupProps) {
  const c = useColors();
  const count = `${group.kinds.length} trades`;
  return (
    <View
      style={[
        styles.group,
        isOpen
          ? { backgroundColor: c.servicesPale, borderColor: c.servicesPale }
          : { borderColor: c.line },
      ]}
    >
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`${group.name}, ${count}`}
        accessibilityState={{ expanded: isOpen }}
        style={({ pressed }) => [styles.groupTitle, pressed && styles.pressed]}
      >
        <View style={styles.words}>
          <Text style={[isOpen ? textStyles.heading : textStyles.rowTitle, { color: c.ink }]}>
            {group.name}
          </Text>
          <Text style={[textStyles.note, { color: isOpen ? c.ink : c.muted }]}>{count}</Text>
        </View>
        <View collapsable={false} style={isOpen && styles.turned}>
          <Icon name="chevronDown" size={22} color={c.ink} />
        </View>
      </Pressable>
      {isOpen ? children : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 32 },
  chips: { marginTop: 24, marginHorizontal: -pageEdge },
  chipRow: { gap: 8 },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  words: { flex: 1 },
  tick: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  found: { marginTop: 24, gap: 12 },
  groups: { marginTop: 16, gap: 10 },
  group: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    gap: 4,
  },
  groupTitle: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  turned: { transform: [{ rotate: '180deg' }] },
  pressed: { opacity: 0.75 },
});
